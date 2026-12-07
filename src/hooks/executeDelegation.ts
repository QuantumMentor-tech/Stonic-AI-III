import { GoogleGenAI } from '@google/genai';
import { getOpenAIResponsesTools } from '../ai-tools';
import { dispatchToolCall } from '../ai-tools/dispatcher';
import { stripInternalToolFields } from '../ai-tools/guardrails';
import { getActiveTools, getDelegationSystemInstruction } from '../config/gemini-config';
import { updateActiveAgentRun } from '../lib/background-agent-gateway';
import { buildSoulPrompt } from '../services/soul/buildSoulPrompt';
import { loadActiveCompanion } from '../services/soul/loadActiveCompanion';
import { Message, MessageStep, MessageStepType, ToolTrace } from '../types';
import { SupportedChatProvider } from './text-agent/types';
import {
    extractOpenAIReasoning,
    extractOpenAIText,
    buildOpenAIInputHistory,
    buildOpenAIReasoningConfig,
    buildGeminiThinkingConfig,
    buildFallbackFinalResponse,
    isTransientError,
    withRetry,
    withTimeout,
} from './text-agent/utils';

export interface DelegationConfig {
    taskDescription: string;
    taskContext?: string;
    modelId: string;
    modelProvider?: SupportedChatProvider;
    userProfile: any;
    markdownNotesPath: string;
    memories: any[];
    thinkingEnabled: boolean;
    runId?: string;
    source?: string;
    signal?: AbortSignal;
    isCancelled?: () => boolean;
    addLog: (type: 'info' | 'success' | 'error' | 'warning' | 'tool', message: string, details?: any) => void;
    setMessages: React.Dispatch<React.SetStateAction<Message[]>>;
    onImageGenerated?: (url: string) => void;
    onDiagramGenerated?: (html: string) => void;
    onDashboardUpdated?: (data: any) => void;
    onNotesUpdated?: (notes: any[]) => void;
    onTasksUpdated?: (tasks: any[]) => void;
    onMemoriesUpdated?: (memories: any[]) => void;
    onYouTubePlay?: (videoId: string) => void;
}

export interface DelegationResult {
    summary: string;
    success: boolean;
    details: string;
    parentContext: string;
    toolTraces: ToolTrace[];
    error?: string;
    tokenUsage?: {
        promptTokens: number;
        completionTokens: number;
        totalTokens: number;
    };
}

const DELEGATION_TIMEOUT_MS = 1800000;
const MODEL_STEP_TIMEOUT_MS = 90000;
const TOOL_TIMEOUT_MS = 120000;
const MAX_TURNS = 50;
const PARENT_SUMMARY_MAX_CHARS = 400;
const PARENT_HANDOFF_MAX_CHARS = 2200;

const cleanParentFacingText = (value: string) =>
    value
        .replace(/\r\n/g, '\n')
        .replace(/```([\s\S]*?)```/g, (_match, code) => {
            const compactCode = String(code || '').trim().replace(/\s+/g, ' ').slice(0, 220);
            return compactCode ? `[code] ${compactCode}` : '[code]';
        })
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();

const buildParentHandoffContext = (finalResponseText: string, fallbackSummary: string) => {
    const source = cleanParentFacingText(finalResponseText || fallbackSummary || '');
    if (!source) return fallbackSummary;
    if (source.length <= PARENT_HANDOFF_MAX_CHARS) return source;

    const headBudget = Math.floor(PARENT_HANDOFF_MAX_CHARS * 0.72);
    const tailBudget = Math.floor(PARENT_HANDOFF_MAX_CHARS * 0.2);
    const head = source.slice(0, headBudget).trim();
    const tail = source.slice(-tailBudget).trim();
    return `${head}\n\n[...completion context truncated...]\n\n${tail}`;
};

const summarizeDetail = (value: unknown): string => {
    if (value === null || value === undefined) return '';
    if (typeof value === 'string') return value.replace(/\s+/g, ' ').trim().slice(0, 96);
    if (typeof value === 'number' || typeof value === 'boolean') return String(value);
    if (Array.isArray(value)) return value.slice(0, 3).map(summarizeDetail).filter(Boolean).join(', ').slice(0, 96);
    if (typeof value === 'object') {
        const preferredKeys = ['command', 'url', 'path', 'filePath', 'selector', 'value', 'text', 'task', 'query', 'topic'];
        for (const key of preferredKeys) {
            if ((value as Record<string, unknown>)[key] !== undefined) {
                return summarizeDetail((value as Record<string, unknown>)[key]);
            }
        }
    }
    return '';
};

const humanizeToolName = (toolName: string): string =>
    toolName
        .replace(/^browser_/, 'Browser ')
        .replace(/^os_/, 'System ')
        .replace(/^fs_/, 'Files ')
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (char) => char.toUpperCase());

export const executeDelegation = async (config: DelegationConfig): Promise<DelegationResult> => {
    const {
        taskDescription,
        taskContext,
        modelId,
        modelProvider,
        userProfile,
        markdownNotesPath,
        thinkingEnabled,
        runId,
        signal,
        isCancelled,
        addLog,
        setMessages,
        onImageGenerated,
        onDiagramGenerated,
        onDashboardUpdated,
        onNotesUpdated,
        onTasksUpdated,
        onMemoriesUpdated,
        onYouTubePlay,
    } = config;

    const electronAPI = (window as any).electronAPI;
    const executedTools: ToolTrace[] = [];
    const requestStartedAt = Date.now();
    let totalPromptTokens = 0;
    let totalCompletionTokens = 0;
    let totalTurns = 0;

    const wasCancelled = () => Boolean(signal?.aborted || isCancelled?.());
    const createCancelledError = () => {
        const error: any = new Error('DELEGATION_CANCELLED');
        error.code = 'DELEGATION_CANCELLED';
        return error;
    };
    const throwIfCancelled = () => {
        if (wasCancelled()) throw createCancelledError();
    };

    const delegationMsgId = `${Date.now()}-delegation`;
    setMessages(prev => [...prev, {
        id: delegationMsgId,
        role: 'assistant',
        text: '',
        thought: thinkingEnabled ? 'Processing delegated task...' : '',
        timestamp: Date.now(),
        isStreaming: true,
        isHidden: true,
        source: 'chat',
        steps: [{ id: 'step-init', type: 'status' as MessageStepType, content: `Delegated: ${taskDescription.slice(0, 100)}...`, timestamp: Date.now() }]
    }]);

    const addStep = (type: MessageStepType, content: string, extra?: Partial<MessageStep>): string => {
        const stepId = `step-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const step: MessageStep = { id: stepId, type, content, timestamp: Date.now(), ...extra };
        setMessages(prev => prev.map(m => m.id === delegationMsgId ? { ...m, steps: [...(m.steps || []), step] } : m));
        return stepId;
    };

    const updateStep = (stepId: string, updates: Partial<MessageStep>) => {
        setMessages(prev => prev.map(m => m.id === delegationMsgId
            ? { ...m, steps: (m.steps || []).map(s => s.id === stepId ? { ...s, ...updates } : s) }
            : m));
    };

    const updateDelegationMessage = (updates: Partial<Message>) => {
        setMessages(prev => prev.map(m => m.id === delegationMsgId ? { ...m, ...updates } : m));
    };

    const updateRunProgress = (summary: string, detail?: string) => {
        if (!runId) return;
        updateActiveAgentRun(runId, {
            summary: summary.slice(0, 120),
            detail: detail?.slice(0, 140) || undefined,
            updatedAt: Date.now(),
        });
    };

    const resolvedProvider: SupportedChatProvider = modelProvider || (modelId?.startsWith('gpt-') ? 'openai' : 'google');
    const modelApiKey = resolvedProvider === 'openai'
        ? await electronAPI.invoke('get-openai-token')
        : resolvedProvider === 'moonshot'
        ? await electronAPI.invoke('get-kimi-token')
        : await electronAPI.invoke('get-gemini-token');
    const toolApiKey = await electronAPI.invoke('get-gemini-token');

    if (!modelApiKey) {
        const details = `${resolvedProvider} API key is not configured.`;
        updateDelegationMessage({ text: details, isStreaming: false });
        return {
            summary: 'API key missing — cannot execute task.',
            success: false,
            details,
            parentContext: details,
            toolTraces: [],
            error: 'API_KEY_MISSING'
        };
    }

    let bootstrapContent: any = null;
    try {
        bootstrapContent = await electronAPI.invoke('read-bootstrap-files');
    } catch {
        bootstrapContent = null;
    }

    let soulBlock = '';
    try {
        const [soulRes, activeCompanion] = await Promise.all([
            electronAPI.invoke('read-soul'),
            loadActiveCompanion(electronAPI, 'delegate'),
        ]);
        if (soulRes?.raw || activeCompanion.block) {
            soulBlock = buildSoulPrompt(soulRes?.raw, 'delegate', activeCompanion.block);
        }
    } catch {
        soulBlock = '';
    }

    const systemInstruction = getDelegationSystemInstruction(
        userProfile,
        markdownNotesPath,
        taskDescription,
        taskContext,
        bootstrapContent,
        soulBlock
    );

    const runnerCtx = {
        addLog,
        electronAPI,
        runId,
        signal,
        isCancelled: wasCancelled,
        executionProfile: 'agentic_worker' as const,
        allowRawToolData: true,
        apiKey: toolApiKey || modelApiKey,
        onImageGenerated: onImageGenerated || (() => {}),
        onDiagramGenerated: onDiagramGenerated || (() => {}),
        onDashboardUpdated: onDashboardUpdated || (() => {}),
        onNotesUpdated: onNotesUpdated || (() => {}),
        onTasksUpdated: onTasksUpdated || (() => {}),
        onMemoriesUpdated: onMemoriesUpdated || (() => {}),
        onYouTubePlay: onYouTubePlay || (() => {}),
        cleanup: () => {},
        getAttachedFiles: () => [],
    };

    try {
        throwIfCancelled();
        addLog('info', `[Delegation] Starting isolated session: "${taskDescription.slice(0, 60)}..."`);
        addLog('info', `[Delegation] Provider: ${resolvedProvider}, Model: ${modelId}`);
        updateRunProgress('Analyzing request', taskDescription);

        let finalResponseText = '';

        if (resolvedProvider === 'openai' || resolvedProvider === 'moonshot') {
            let targetModel = modelId || (resolvedProvider === 'moonshot' ? 'moonshot-v1-8k' : 'gpt-5-mini');
            if (targetModel.startsWith('moonshot/')) targetModel = targetModel.replace('moonshot/', '');
            if (targetModel.startsWith('openai/')) targetModel = targetModel.replace('openai/', '');

            const openAITools = getOpenAIResponsesTools('chatbot');
            const moonshotTools = openAITools.map((tool: any) => ({
                type: 'function',
                function: { name: tool.name, description: tool.description, parameters: tool.parameters }
            }));
            const reasoningConfig = buildOpenAIReasoningConfig(thinkingEnabled);

            const createResponse = async (payload: any) => {
                const response = await withRetry(
                    () => withTimeout(async () => {
                        throwIfCancelled();
                        const controller = new AbortController();
                        const onAbort = () => controller.abort();
                        const abortTimer = setTimeout(() => controller.abort(), MODEL_STEP_TIMEOUT_MS);
                        if (signal) signal.addEventListener('abort', onAbort, { once: true });
                        try {
                            const fetchUrl = resolvedProvider === 'moonshot'
                                ? 'https://api.moonshot.ai/v1/chat/completions'
                                : 'https://api.openai.com/v1/responses';
                            const headers = {
                                'Content-Type': 'application/json',
                                'Authorization': `Bearer ${modelApiKey}`
                            };
                            return await fetch(fetchUrl, {
                                method: 'POST',
                                headers,
                                body: JSON.stringify(payload),
                                signal: controller.signal
                            });
                        } finally {
                            clearTimeout(abortTimer);
                            if (signal) signal.removeEventListener('abort', onAbort);
                        }
                    }, MODEL_STEP_TIMEOUT_MS + 5000, 'Delegation LLM step'),
                    {
                        attempts: 2,
                        shouldRetry: isTransientError,
                        onRetry: (error, attempt) => addLog('warning', `Delegation retry ${attempt}/2`, { reason: error?.message || String(error) })
                    }
                );

                if (!response.ok) {
                    const errorPayload = await response.text();
                    throw new Error(`${resolvedProvider} API error ${response.status}: ${errorPayload}`);
                }
                return response.json();
            };

            let cumulativeReasoning = '';
            let turns = 0;
            let responseData: any = await createResponse(
                resolvedProvider === 'moonshot'
                    ? {
                        model: targetModel,
                        messages: [{ role: 'system', content: systemInstruction }, { role: 'user', content: taskDescription }],
                        tools: moonshotTools,
                        tool_choice: 'auto',
                        max_tokens: 8192,
                        temperature: 1.0,
                        stream: false,
                    }
                    : {
                        model: targetModel,
                        instructions: systemInstruction,
                        input: buildOpenAIInputHistory([], taskDescription, thinkingEnabled),
                        tools: openAITools,
                        tool_choice: 'auto',
                        parallel_tool_calls: false,
                        max_output_tokens: 8192,
                        reasoning: reasoningConfig,
                        truncation: 'auto',
                        store: true
                    }
            );

            while (turns < MAX_TURNS) {
                throwIfCancelled();
                if (Date.now() - requestStartedAt > DELEGATION_TIMEOUT_MS) throw new Error('Delegation exceeded maximum runtime');

                const usage = responseData?._cortexa?.usage || responseData?.usage || {};
                totalPromptTokens += Number(usage.prompt_tokens ?? usage.promptTokens ?? usage.input_tokens ?? 0);
                totalCompletionTokens += Number(usage.completion_tokens ?? usage.completionTokens ?? usage.output_tokens ?? 0);
                totalTurns++;

                const turnReasoning = extractOpenAIReasoning(responseData);
                if (turnReasoning && thinkingEnabled) {
                    cumulativeReasoning = [cumulativeReasoning, turnReasoning].filter(Boolean).join('\n').trim();
                    updateDelegationMessage({ thought: cumulativeReasoning });
                    addStep('thinking', turnReasoning);
                }

                const responseText = extractOpenAIText(responseData);
                if (responseText) {
                    finalResponseText = responseText;
                    updateDelegationMessage({ text: finalResponseText });
                    addStep('response', responseText);
                    updateRunProgress('Reviewing model response', responseText);
                }

                const functionCalls = resolvedProvider === 'moonshot'
                    ? (responseData.choices?.[0]?.message?.tool_calls || [])
                    : (Array.isArray(responseData?.output) ? responseData.output.filter((item: any) => item?.type === 'function_call') : []);

                if (functionCalls.length === 0) break;

                const functionOutputs: any[] = [];
                for (const call of functionCalls) {
                    throwIfCancelled();
                    const toolName = call.function?.name || call.name;
                    let parsedArgs = {};
                    try {
                        const rawArgs = call.function?.arguments || call.arguments;
                        parsedArgs = typeof rawArgs === 'string' ? JSON.parse(rawArgs || '{}') : (rawArgs || {});
                    } catch {
                        parsedArgs = {};
                    }

                    const actionStepId = addStep('action', toolName, { toolName, toolArgs: parsedArgs, isActive: true });
                    updateRunProgress(humanizeToolName(toolName), summarizeDetail(parsedArgs) || 'Running...');

                    let toolResult;
                    try {
                        const toolExecution: any = await withTimeout(
                            () => dispatchToolCall(toolName, parsedArgs, runnerCtx as any),
                            TOOL_TIMEOUT_MS,
                            `Tool ${toolName}`
                        );
                        const { response, trace } = toolExecution;
                        toolResult = response;
                        executedTools.push(trace);
                        updateStep(actionStepId, { isActive: false, toolTrace: trace });
                        updateDelegationMessage({ toolTraces: [...executedTools] });
                    } catch (error: any) {
                        toolResult = { error: error.message };
                    }

                    if (toolResult?._breakLoop) {
                        if (toolResult.result) {
                            finalResponseText = toolResult.result;
                            updateDelegationMessage({ text: finalResponseText });
                            addStep('response', toolResult.result);
                        }
                        turns = MAX_TURNS;
                        break;
                    }

                    const toolResultForModel = stripInternalToolFields(toolResult);
                    if (resolvedProvider === 'moonshot') {
                        functionOutputs.push({ tool_call_id: call.id, role: 'tool', name: toolName, content: JSON.stringify(toolResultForModel) });
                    } else {
                        functionOutputs.push({ type: 'function_call_output', call_id: call.call_id, output: JSON.stringify(toolResultForModel) });
                    }
                    if (toolResult?._middleware?.stopBatch) break;
                }

                if (turns >= MAX_TURNS) break;

                responseData = await createResponse(
                    resolvedProvider === 'moonshot'
                        ? {
                            model: targetModel,
                            messages: [
                                { role: 'system', content: systemInstruction },
                                { role: 'user', content: taskDescription },
                                responseData.choices[0].message,
                                ...functionOutputs
                            ],
                            tools: moonshotTools,
                            tool_choice: 'auto',
                            max_tokens: 8192,
                            temperature: 1.0,
                        }
                        : {
                            model: targetModel,
                            previous_response_id: responseData.id,
                            instructions: systemInstruction,
                            input: functionOutputs,
                            tools: openAITools,
                            tool_choice: 'auto',
                            parallel_tool_calls: false,
                            max_output_tokens: 8192,
                            reasoning: reasoningConfig,
                            truncation: 'auto',
                            store: true
                        }
                );
                turns++;
            }

            if (!finalResponseText.trim()) {
                finalResponseText = buildFallbackFinalResponse(executedTools, finalResponseText, 'Model did not generate final text');
            }
        } else {
            let targetModel = modelId || 'gemini-2.5-flash';
            if (targetModel.startsWith('google/')) targetModel = targetModel.replace('google/', '');

            const client = new GoogleGenAI({ apiKey: modelApiKey });
            const contentHistory: any[] = [{ role: 'user', parts: [{ text: taskDescription }] }];
            const geminiConfig: any = {
                tools: getActiveTools() as any,
                systemInstruction,
                thinkingConfig: buildGeminiThinkingConfig(targetModel, thinkingEnabled),
                safetySettings: [
                    { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
                    { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
                    { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
                    { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
                ] as any,
                maxOutputTokens: 8192,
                temperature: 1.0,
            };

            let turns = 0;
            let cumulativeReasoning = '';
            while (turns < MAX_TURNS) {
                throwIfCancelled();
                if (Date.now() - requestStartedAt > DELEGATION_TIMEOUT_MS) throw new Error('Delegation exceeded maximum runtime');

                const result: any = await withRetry(
                    () => withTimeout(
                        () => (client.models as any).generateContent({ model: targetModel, config: geminiConfig, contents: contentHistory }),
                        MODEL_STEP_TIMEOUT_MS,
                        'Delegation Gemini step'
                    ),
                    {
                        attempts: 2,
                        shouldRetry: isTransientError,
                        onRetry: (error, attempt) => addLog('warning', `Delegation Gemini retry ${attempt}/2`, { reason: error?.message || String(error) })
                    }
                );

                totalPromptTokens += Number(result?.usageMetadata?.promptTokenCount || 0);
                totalCompletionTokens += Number(result?.usageMetadata?.candidatesTokenCount || 0);
                totalTurns++;

                const parts = result?.candidates?.[0]?.content?.parts || [];
                const functionCalls = result?.functionCalls || [];
                const text = typeof result?.text === 'function' ? result.text() : (result?.text || '');

                const thoughtPart = parts.find((p: any) => p.thought === true || typeof p.thought === 'string');
                if (thoughtPart && thinkingEnabled) {
                    const turnReasoning = typeof thoughtPart === 'string' ? thoughtPart : (thoughtPart.text || thoughtPart.thought);
                    if (turnReasoning) {
                        cumulativeReasoning = [cumulativeReasoning, turnReasoning].filter(Boolean).join('\n').trim();
                        updateDelegationMessage({ thought: cumulativeReasoning });
                        addStep('thinking', turnReasoning);
                    }
                }

                if (text) {
                    finalResponseText = text;
                    updateDelegationMessage({ text: finalResponseText });
                    addStep('response', text);
                    updateRunProgress('Reviewing model response', text);
                }

                if (!functionCalls.length) break;

                contentHistory.push({ role: 'model', parts });
                const functionResponseParts: any[] = [];

                for (const call of functionCalls) {
                    throwIfCancelled();
                    const actionStepId = addStep('action', call.name, { toolName: call.name, toolArgs: call.args, isActive: true });
                    updateRunProgress(humanizeToolName(call.name), summarizeDetail(call.args) || 'Running...');

                    let toolResult;
                    try {
                        const toolExecution: any = await withTimeout(
                            () => dispatchToolCall(call.name as string, call.args, runnerCtx as any),
                            TOOL_TIMEOUT_MS,
                            `Tool ${call.name}`
                        );
                        const { response, trace } = toolExecution;
                        toolResult = response;
                        executedTools.push(trace);
                        updateStep(actionStepId, { isActive: false, toolTrace: trace });
                        updateDelegationMessage({ toolTraces: [...executedTools] });
                    } catch (error: any) {
                        toolResult = { error: error.message };
                    }

                    if (toolResult?._breakLoop) {
                        if (toolResult.result) {
                            finalResponseText = toolResult.result;
                            updateDelegationMessage({ text: finalResponseText });
                            addStep('response', toolResult.result);
                        }
                        turns = MAX_TURNS;
                        break;
                    }

                    if (toolResult?._screenshotForVision) {
                        functionResponseParts.push({
                            inlineData: {
                                mimeType: toolResult._screenshotForVision.mimeType,
                                data: toolResult._screenshotForVision.data
                            }
                        });
                        delete toolResult._screenshotForVision;
                    }

                    functionResponseParts.push({
                        functionResponse: { name: call.name, response: stripInternalToolFields(toolResult) }
                    });
                    if (toolResult?._middleware?.stopBatch) break;
                }

                if (turns >= MAX_TURNS) break;
                contentHistory.push({ role: 'user', parts: functionResponseParts });
                turns++;
            }

            if (!finalResponseText.trim()) {
                finalResponseText = buildFallbackFinalResponse(executedTools, finalResponseText, 'Model did not generate final text');
            }
        }

        const failedTools = executedTools.filter(t => !t.success);
        const success = failedTools.length === 0;
        let summary = cleanParentFacingText(finalResponseText).replace(/[#*_`]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, PARENT_SUMMARY_MAX_CHARS);
        if (!summary) {
            summary = success
                ? `Task completed. ${executedTools.length} tools executed successfully.`
                : `Task had ${failedTools.length} issue(s). Check chat for details.`;
        }
        const parentContext = buildParentHandoffContext(finalResponseText, summary);

        updateDelegationMessage({ text: finalResponseText, isStreaming: false });
        addLog('success', `[Delegation] Complete. ${executedTools.length} tools, ${success ? 'all succeeded' : failedTools.length + ' failed'}.`);

        return {
            summary,
            success,
            details: finalResponseText,
            parentContext,
            toolTraces: executedTools,
            tokenUsage: {
                promptTokens: totalPromptTokens,
                completionTokens: totalCompletionTokens,
                totalTokens: totalPromptTokens + totalCompletionTokens,
            },
        };
    } catch (error: any) {
        if (error?.code === 'DELEGATION_CANCELLED' || error?.message === 'DELEGATION_CANCELLED') {
            const cancelledText = 'Task cancelled by user.';
            updateDelegationMessage({ text: cancelledText, isStreaming: false, thought: '' });
            addLog('warning', '[Delegation] Cancelled by user.');
            return {
                summary: 'Task cancelled.',
                success: false,
                details: cancelledText,
                parentContext: cancelledText,
                toolTraces: executedTools,
                error: 'DELEGATION_CANCELLED',
            };
        }

        const errorText = `Delegation failed: ${error.message}`;
        console.error('[Delegation] Error:', error);
        addLog('error', `[Delegation] Failed: ${error.message}`);
        updateDelegationMessage({ text: errorText, isStreaming: false });

        return {
            summary: `Task failed: ${error.message.slice(0, 150)}`,
            success: false,
            details: errorText,
            parentContext: buildParentHandoffContext(errorText, `Task failed: ${error.message.slice(0, 150)}`),
            toolTraces: executedTools,
            error: error.message,
        };
    }
};
