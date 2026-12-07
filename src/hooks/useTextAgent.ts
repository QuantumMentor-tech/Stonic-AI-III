import { useState, useCallback, useRef } from 'react';
import { GoogleGenAI } from '@google/genai';
import { getActiveTools, getChatSystemInstruction } from '../config/gemini-config';
import { getOpenAIResponsesTools } from '../ai-tools';
import { dispatchToolCall } from '../ai-tools/dispatcher';
import { stripInternalToolFields } from '../ai-tools/guardrails';
import { Message, MessageStep, MessageStepType, ToolTrace } from '../types';
import { pruneHistoryByTokens } from '../lib/token-utils';
import { buildSoulPrompt } from '../services/soul/buildSoulPrompt';
import { isNormalModeCommand, loadActiveCompanion } from '../services/soul/loadActiveCompanion';

// Modular sub-modules
import { SupportedChatProvider, UseTextAgentProps } from './text-agent/types';
import {
    extractOpenAIText,
    extractOpenAIReasoning,
    buildOpenAIInputHistory,
    buildOpenAIReasoningConfig,
    buildGeminiThinkingConfig,
    isTransientError,
    sleep,
    withTimeout,
    withRetry,
    buildFallbackFinalResponse,
} from './text-agent/utils';

export const useTextAgent = ({
    userProfile,
    markdownNotesPath,
    memories,
    onImageGenerated,
    onDiagramGenerated,
    onDashboardUpdated,
    onNotesUpdated,
    onTasksUpdated,
    onMemoriesUpdated,
    onYouTubePlay,
    thinkingEnabled,
    modelId,
    modelProvider,
    addLog,
    messages,
    setMessages
}: UseTextAgentProps) => {
    const CHAT_CONTEXT_TOKEN_BUDGET = 500000;
    const REQUEST_TIMEOUT_MS = 1800000;     // 30 minutes (was 3 min) — allows long multi-step tasks
    const MODEL_STEP_TIMEOUT_MS = 90000;    // 90 seconds (was 45s) — more thinking time per step
    const TOOL_TIMEOUT_MS = 120000;         // 2 minutes (was 30s) — long commands like npm install, API calls

    const [isProcessing, setIsProcessing] = useState(false);
    const isProcessingRef = useRef(false);
    const activeRequestIdRef = useRef(0);
    const cancelRequestedRef = useRef(false);
    const currentAssistantMsgIdRef = useRef<string | null>(null);

    const electronAPI = (window as any).electronAPI;

    const log = useCallback((type: 'info' | 'success' | 'error' | 'warning' | 'tool', message: string, details?: any) => {
        addLog(type, `[TextAgent] ${message}`, details);
    }, [addLog]);

    const stopProcessing = useCallback(async () => {
        if (!isProcessingRef.current) return;

        cancelRequestedRef.current = true;
        activeRequestIdRef.current += 1;
        isProcessingRef.current = false;
        setIsProcessing(false);

        const assistantMsgId = currentAssistantMsgIdRef.current;
        if (assistantMsgId) {
            setMessages(prev => prev.map(m => (
                m.id === assistantMsgId
                    ? { ...m, isStreaming: false, thought: (m.thought || '').trim() || 'Stopped by user.' }
                    : m
            )));
            currentAssistantMsgIdRef.current = null;
        }

        log('warning', 'Current chat task stopped by user.');
    }, [log, setMessages]);

    const processMessage = useCallback(async (
        messageText: string,
        chatId: string
    ): Promise<string | null> => {
        if (!messageText.trim()) return null;

        const requestId = activeRequestIdRef.current + 1;
        activeRequestIdRef.current = requestId;
        cancelRequestedRef.current = false;

        const isRequestActive = () =>
            activeRequestIdRef.current === requestId && !cancelRequestedRef.current;

        const abortIfStopped = () => {
            if (!isRequestActive()) {
                const stoppedError: any = new Error('STOPPED_BY_USER');
                stoppedError.code = 'STOPPED_BY_USER';
                throw stoppedError;
            }
        };

        isProcessingRef.current = true;
        setIsProcessing(true);
        log('info', `Processing message for chat ${chatId}: ${messageText}`);

        const userMsgId = `${Date.now()}-u-wa`;
        const newUserMsg: Message = {
            id: userMsgId,
            role: 'user',
            text: messageText,
            timestamp: Date.now(),
            source: 'chat'
        };
        setMessages(prev => [...prev, newUserMsg]);

        try {
            abortIfStopped();

            const resolvedProvider: SupportedChatProvider = modelProvider || (modelId?.startsWith('gpt-') ? 'openai' : 'google');
            const modelApiKey = resolvedProvider === 'openai'
                ? await electronAPI.invoke('get-openai-token')
                : resolvedProvider === 'moonshot' 
                ? await electronAPI.invoke('get-kimi-token')
                : await electronAPI.invoke('get-gemini-token');
            const toolApiKey = await electronAPI.invoke('get-gemini-token');

            abortIfStopped();

            if (!modelApiKey) {
                const missingProvider = resolvedProvider === 'openai'
                    ? 'OpenAI'
                    : resolvedProvider === 'moonshot'
                    ? 'Kimi'
                    : 'Gemini';
                log('error', `${missingProvider} API key is missing.`);
                return `I'm sorry, I can't process your request because the ${missingProvider} API key is missing.`;
            }

            // Fetch available skills (menu card only — name + description)
            let skillsMenu: Array<{name: string, description: string}> = [];
            try {
                const skillsResult = await electronAPI.invoke('skills-get-all');
                if (skillsResult?.skills) {
                    skillsMenu = skillsResult.skills
                        .filter((s: any) => s.enabled)
                        .map((s: any) => ({ name: s.name, description: s.description }));
                }
            } catch (e) { /* skills are optional — don't block AI */ }

            // ═══ Load Bootstrap Files (.cortexa/) ═══
            let bootstrapContent: any = null;
            try {
                bootstrapContent = await electronAPI.invoke('read-bootstrap-files');
                if (bootstrapContent?.user || bootstrapContent?.memory) {
                    log('info', `Bootstrap loaded: USER.md=${bootstrapContent.user ? 'yes' : 'no'}, MEMORY.md=${bootstrapContent.memory ? 'yes' : 'no'}, DailyLog=${bootstrapContent.dailyLogToday ? 'yes' : 'no'}`);
                }
            } catch (e) { /* bootstrap files are optional — don't block AI */ }

            if (isNormalModeCommand(messageText)) {
                try {
                    await electronAPI.invoke('companion-set-active', null);
                    window.dispatchEvent(new CustomEvent('cortexa-companion-updated'));
                } catch { /* ignore */ }
            }

            let soulBlock = '';
            try {
                const [soulRes, activeCompanion] = await Promise.all([
                    electronAPI.invoke('read-soul'),
                    loadActiveCompanion(electronAPI, 'text'),
                ]);
                if (soulRes?.raw || activeCompanion.block) {
                    soulBlock = buildSoulPrompt(soulRes?.raw, 'text', activeCompanion.block);
                }
            } catch (e) { /* Soul is optional */ }

            const systemInstruction = getChatSystemInstruction(
                userProfile,
                [],
                thinkingEnabled,
                markdownNotesPath,
                memories,
                skillsMenu,
                bootstrapContent,
                '',
                soulBlock
            );
            const contextMessages = pruneHistoryByTokens(messages, CHAT_CONTEXT_TOKEN_BUDGET, systemInstruction);
            const requestStartedAt = Date.now();
            const executedTools: ToolTrace[] = [];
            let totalPromptTokens = 0;
            let totalCompletionTokens = 0;
            let totalTurns = 0;

            const assistantMsgId = `${Date.now()}-a-wa`;
            currentAssistantMsgIdRef.current = assistantMsgId;
            setMessages(prev => [...prev, {
                id: assistantMsgId,
                role: 'assistant',
                text: '',
                thought: thinkingEnabled ? 'Thinking...' : '',
                timestamp: Date.now(),
                isStreaming: true,
                source: 'chat',
                steps: []
            }]);

            // --- Step helpers for sequential timeline rendering ---
            const addStep = (type: MessageStepType, content: string, extra?: Partial<MessageStep>): string => {
                const stepId = `step-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
                const step: MessageStep = { id: stepId, type, content, timestamp: Date.now(), ...extra };
                setMessages(prev => prev.map(m => m.id === assistantMsgId
                    ? { ...m, steps: [...(m.steps || []), step] }
                    : m
                ));
                return stepId;
            };

            const updateStep = (stepId: string, updates: Partial<MessageStep>) => {
                setMessages(prev => prev.map(m => m.id === assistantMsgId
                    ? { ...m, steps: (m.steps || []).map(s => s.id === stepId ? { ...s, ...updates } : s) }
                    : m
                ));
            };

            const createRunnerContext = () => ({
                addLog: log,
                electronAPI,
                apiKey: toolApiKey || modelApiKey,
                executionProfile: 'chat_full' as const,
                allowRawToolData: true,
                onImageGenerated: onImageGenerated || (() => {}),
                onDiagramGenerated: onDiagramGenerated || (() => {}),
                onDashboardUpdated: onDashboardUpdated || (() => {}),
                onNotesUpdated: onNotesUpdated || (() => {}),
                onTasksUpdated: onTasksUpdated || (() => {}),
                onMemoriesUpdated: onMemoriesUpdated || (() => {}),
                onYouTubePlay: onYouTubePlay || (() => {}),
                cleanup: () => {},
                getAttachedFiles: () => [],
                getRecentMessages: () => messages,
            });

            const reportManagedUsage = async () => {};

            if (resolvedProvider === 'openai' || resolvedProvider === 'moonshot') {
                let targetModel = modelId || (resolvedProvider === 'moonshot' ? 'moonshot-v1-8k' : 'gpt-5-mini');
                if (targetModel.startsWith('moonshot/')) targetModel = targetModel.replace('moonshot/', '');
                if (targetModel.startsWith('openai/')) targetModel = targetModel.replace('openai/', '');
                const openAITools = getOpenAIResponsesTools('chatbot');
                // Moonshot uses chat/completions format: {type:'function', function:{name,description,parameters}}
                // OpenAI Responses uses flat format: {type:'function', name, description, parameters}
                const moonshotTools = openAITools.map((tool: any) => ({
                    type: 'function',
                    function: {
                        name: tool.name,
                        description: tool.description,
                        parameters: tool.parameters
                    }
                }));
                const reasoningConfig = buildOpenAIReasoningConfig(thinkingEnabled);
                const createOpenAIResponse = async (payload: any) => {
                    const response = await withRetry(
                        () => withTimeout(async () => {
                            const controller = new AbortController();
                            const abortTimer = setTimeout(() => controller.abort(), MODEL_STEP_TIMEOUT_MS);

                            try {
                                const fetchUrl = resolvedProvider === 'moonshot'
                                    ? 'https://api.moonshot.ai/v1/chat/completions'
                                    : 'https://api.openai.com/v1/responses';
                                const headers: any = {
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
                            }
                        }, MODEL_STEP_TIMEOUT_MS + 5000, 'OpenAI response'),
                        {
                            attempts: 2,
                            shouldRetry: isTransientError,
                            onRetry: (error, attempt) => {
                                log('warning', `OpenAI step retry ${attempt}/2`, { reason: error?.message || String(error) });
                            }
                        }
                    );

                    if (!response.ok) {
                        const errorPayload = await response.text();
                        const apiName = resolvedProvider === 'moonshot' ? 'Moonshot' : 'OpenAI';
                        throw new Error(`${apiName} API error ${response.status}: ${errorPayload}`);
                    }

                    return response.json();
                };

                let finalResponseText = '';
                let cumulativeReasoning = '';
                let turns = 0;
                const MAX_TURNS = 50;  // 50 turns (was 10) — enables complex multi-step tasks

                const apiName = resolvedProvider === 'moonshot' ? 'Moonshot API (OpenAI Compatible)' : 'OpenAI Responses API';
                log('info', `Sending message to ${targetModel} via ${apiName}...`);

                let responseData: any = await createOpenAIResponse(
                    resolvedProvider === 'moonshot' ? {
                        model: targetModel,
                        messages: [
                            { role: 'system', content: systemInstruction },
                            ...buildOpenAIInputHistory(contextMessages, messageText, false) // thinking is handled naturally by Kimi 2.5
                        ],
                        tools: moonshotTools,
                        tool_choice: 'auto',
                        max_tokens: 8192,
                        temperature: 1.0,
                    } : {
                        model: targetModel,
                        instructions: systemInstruction,
                        input: buildOpenAIInputHistory(contextMessages, messageText, thinkingEnabled),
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
                    abortIfStopped();
                    if (Date.now() - requestStartedAt > REQUEST_TIMEOUT_MS) {
                        throw new Error('Request exceeded maximum safe runtime');
                    }

                    const usage = responseData?._cortexa?.usage || responseData?.usage || {};
                    totalPromptTokens += Number(usage.prompt_tokens ?? usage.promptTokens ?? usage.input_tokens ?? 0);
                    totalCompletionTokens += Number(usage.completion_tokens ?? usage.completionTokens ?? usage.output_tokens ?? 0);
                    totalTurns++;

                    const turnReasoning = extractOpenAIReasoning(responseData);
                    if (turnReasoning && thinkingEnabled) {
                        cumulativeReasoning = [cumulativeReasoning, turnReasoning].filter(Boolean).join('\n').trim();
                        setMessages(prev => prev.map(m => m.id === assistantMsgId ? { ...m, thought: cumulativeReasoning } : m));
                        addStep('thinking', turnReasoning);
                    }

                    const responseText = extractOpenAIText(responseData);
                    if (responseText) {
                        finalResponseText = responseText;
                        setMessages(prev => prev.map(m => m.id === assistantMsgId ? { ...m, text: finalResponseText } : m));
                        addStep('response', responseText);
                    }

                    const functionCalls = resolvedProvider === 'moonshot'
                        ? (responseData.choices?.[0]?.message?.tool_calls || [])
                        : (Array.isArray(responseData?.output)
                            ? responseData.output.filter((item: any) => item?.type === 'function_call')
                            : []);

                    if (functionCalls.length === 0) {
                        break;
                    }

                    log('info', `Function calls detected: ${functionCalls.map((call: any) => call.function?.name || call.name).join(', ')}`);
                    addStep('status', `Executing ${functionCalls.length} tool${functionCalls.length > 1 ? 's' : ''}...`);
                    setMessages(prev => prev.map(m => m.id === assistantMsgId ? {
                        ...m,
                        thought: [cumulativeReasoning, 'Executing tools...'].filter(Boolean).join('\n').trim(),
                        toolTraces: [...executedTools]
                    } : m));

                    const functionOutputs: any[] = [];
                    const screenshotsForVision: Array<{toolName: string, data: string, mimeType: string}> = [];
                    let breakLoop = false;
                    for (const call of functionCalls) {
                        abortIfStopped();
                        const toolStartedAt = Date.now();

                        const toolName = call.function?.name || call.name;
                        
                        let parsedArgs = {};
                        try {
                            const rawArgs = call.function?.arguments || call.arguments;
                            parsedArgs = typeof rawArgs === 'string'
                                ? JSON.parse(rawArgs || '{}')
                                : (rawArgs || {});
                        } catch (error: any) {
                            parsedArgs = {};
                            log('warning', `Failed to parse tool arguments for ${toolName}: ${error?.message || error}`);
                        }

                        const actionStepId = addStep('action', toolName, {
                            toolName: toolName,
                            toolArgs: parsedArgs,
                            isActive: true
                        });

                        let toolResult;
                        try {
                            const { response, trace } = await withTimeout(
                                () => dispatchToolCall(toolName, parsedArgs, createRunnerContext() as any),
                                TOOL_TIMEOUT_MS,
                                `Tool ${toolName}`
                            );
                            toolResult = response;
                            executedTools.push(trace);
                            
                            updateStep(actionStepId, { isActive: false, toolTrace: trace });
                            setMessages(prev => prev.map(m => m.id === assistantMsgId ? {
                                ...m,
                                toolTraces: [...executedTools]
                            } : m));

                            log(trace.success ? 'success' : 'warning', `Tool ${toolName} ${trace.success ? 'completed' : 'returned issue'} in ${(trace.durationMs / 1000).toFixed(1)}s`, {
                                outcome: trace.outcome
                            });
                        } catch (error: any) {
                            toolResult = { error: error.message };
                        }

                        if (toolResult?._breakLoop) {
                            if (toolResult.result) {
                                finalResponseText = toolResult.result;
                                setMessages(prev => prev.map(m => m.id === assistantMsgId ? { ...m, text: finalResponseText } : m));
                                addStep('response', toolResult.result);
                            }
                            breakLoop = true;
                            break;
                        }

                        // Extract screenshot for vision BEFORE stripping internal fields
                        if (toolResult?._screenshotForVision?.data) {
                            screenshotsForVision.push({
                                toolName,
                                data: toolResult._screenshotForVision.data,
                                mimeType: toolResult._screenshotForVision.mimeType || 'image/jpeg'
                            });
                        }

                        const toolResultForModel = stripInternalToolFields(toolResult);

                        if (resolvedProvider === 'moonshot') {
                            functionOutputs.push({
                                tool_call_id: call.id,
                                role: 'tool',
                                name: toolName,
                                content: JSON.stringify(toolResultForModel)
                            });
                        } else {
                            functionOutputs.push({
                                type: 'function_call_output',
                                call_id: call.call_id,
                                output: JSON.stringify(toolResultForModel)
                            });
                        }

                        if (toolResult?._middleware?.stopBatch) {
                            break;
                        }
                    }

                    if (breakLoop) break;
                    abortIfStopped();

                    // Inject browser screenshots as visual context for the model
                    if (screenshotsForVision.length > 0) {
                        for (const screenshot of screenshotsForVision) {
                            if (resolvedProvider === 'moonshot') {
                                // Moonshot/Kimi uses OpenAI-compatible vision format
                                functionOutputs.push({
                                    role: 'user',
                                    content: [
                                        { type: 'text', text: `[BROWSER SCREENSHOT from ${screenshot.toolName}] Analyze this image to see what is currently displayed on the browser page. Use this visual to decide your next action:` },
                                        { type: 'image_url', image_url: { url: `data:${screenshot.mimeType};base64,${screenshot.data}` } }
                                    ]
                                });
                            } else {
                                // OpenAI Responses API vision format
                                functionOutputs.push({
                                    type: 'message',
                                    role: 'user',
                                    content: [
                                        { type: 'input_text', text: `[BROWSER SCREENSHOT from ${screenshot.toolName}] Analyze this image to see what is currently displayed on the browser page. Use this visual to decide your next action:` },
                                        { type: 'input_image', image_url: `data:${screenshot.mimeType};base64,${screenshot.data}` }
                                    ]
                                });
                            }
                        }
                        const injectedCount = screenshotsForVision.length;
                        screenshotsForVision.length = 0; // Clear after injecting
                        log('info', `Injected ${injectedCount} browser screenshot(s) as visual context for model`);
                    }

                    if (resolvedProvider === 'moonshot') {
                        // Append tool outputs + screenshots for Moonshot
                        responseData = await createOpenAIResponse({
                            model: targetModel,
                            messages: [
                                { role: 'system', content: systemInstruction },
                                ...buildOpenAIInputHistory(contextMessages, messageText, false),
                                responseData.choices[0].message,
                                ...functionOutputs
                            ],
                            tools: moonshotTools,
                            tool_choice: 'auto',
                            max_tokens: 8192,
                            temperature: 1.0,
                        });
                    } else {
                        responseData = await createOpenAIResponse({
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
                        });
                    }
                    turns++;
                }

                if (!finalResponseText.trim()) {
                    finalResponseText = buildFallbackFinalResponse(
                        executedTools,
                        finalResponseText,
                        turns >= MAX_TURNS
                            ? 'Maximum tool-chain turns hit ho gaye thay'
                            : 'Model final text generate nahi kar saka'
                    );
                    setMessages(prev => prev.map(m => m.id === assistantMsgId ? { ...m, text: finalResponseText } : m));
                }

                if (!isRequestActive()) return null;
                log('info', 'Request summary', {
                    provider: resolvedProvider,
                    model: targetModel,
                    durationMs: Date.now() - requestStartedAt,
                    turns,
                    tools: executedTools.map((tool) => ({
                        name: tool.name,
                        success: tool.success,
                        durationMs: tool.durationMs
                    })),
                    usedFallback: !extractOpenAIText(responseData).trim() && !!finalResponseText.trim()
                });
                setMessages(prev => prev.map(m => m.id === assistantMsgId ? { ...m, isStreaming: false } : m));
                log('success', 'Final response generated.');
                await reportManagedUsage();

                return finalResponseText;
            }

            let targetModel = modelId || 'gemini-2.5-flash';
            if (targetModel.startsWith('google/')) targetModel = targetModel.replace('google/', '');

            const client = new GoogleGenAI({ apiKey: modelApiKey });

            const contentHistory = contextMessages.map(m => {
                const role = m.role === 'assistant' ? 'model' : 'user';
                const parts: any[] = [];

                if (m.thought) {
                    parts.push({ text: m.thought, thought: true });
                }

                if (m.text) {
                    parts.push({ text: m.text });
                }

                if (m.toolCalls) {
                    m.toolCalls.forEach((tc: any) => parts.push({ functionCall: tc }));
                }

                if (m.functionResponse) {
                    parts.push({ functionResponse: m.functionResponse });
                }

                return { role, parts };
            });

            contentHistory.push({ role: 'user', parts: [{ text: messageText }] });

            const tools = getActiveTools();
            const config: any = {
                tools: tools.length > 0 ? tools as any : undefined,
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

            log('info', `Sending message to ${targetModel} via Direct API... (Reasoning: ${thinkingEnabled ? 'ON' : 'OFF'})`);

            let turns = 0;
            const MAX_TURNS = 50;  // 50 turns (was 10) — enables complex multi-step tasks
            let finalResponseText = '';
            let cumulativeReasoning = '';

            while (turns < MAX_TURNS) {
                abortIfStopped();
                if (Date.now() - requestStartedAt > REQUEST_TIMEOUT_MS) {
                    throw new Error('Request exceeded maximum safe runtime');
                }
                const result: any = await withRetry(
                    () => withTimeout(
                        async () => {
                            return (client.models as any).generateContent({
                                model: targetModel,
                                config,
                                contents: contentHistory
                            });
                        },
                        MODEL_STEP_TIMEOUT_MS,
                        `Gemini step for ${targetModel}`
                    ),
                    {
                        attempts: 2,
                        shouldRetry: isTransientError,
                        onRetry: (error, attempt) => {
                            log('warning', `Gemini step retry ${attempt}/2`, { reason: error?.message || String(error) });
                        }
                    }
                );
                abortIfStopped();

                const candidate = result?.candidates?.[0];
                const parts = candidate?.content?.parts || [];
                const functionCalls = result?.functionCalls || [];
                const text = typeof result?.text === 'function' ? result.text() : (result?.text || '');
                totalPromptTokens += Number(result?.usageMetadata?.promptTokenCount || 0);
                totalCompletionTokens += Number(result?.usageMetadata?.candidatesTokenCount || 0);
                totalTurns++;

                let turnReasoning = '';
                const thoughtPart = parts.find((p: any) => p.thought === true || typeof p.thought === 'string' || p.reasoning_content || p.reasoning);
                if (thoughtPart) {
                    turnReasoning = typeof thoughtPart === 'string' ? thoughtPart : (thoughtPart.text || thoughtPart.thought || thoughtPart.reasoning_content || thoughtPart.reasoning);
                }

                if (turnReasoning && thinkingEnabled) {
                    abortIfStopped();
                    cumulativeReasoning += `\n${turnReasoning}`;
                    setMessages(prev => prev.map(m => m.id === assistantMsgId ? { ...m, thought: cumulativeReasoning.trim() } : m));
                    addStep('thinking', turnReasoning);
                }

                if (text) {
                    abortIfStopped();
                    finalResponseText = text;
                    setMessages(prev => prev.map(m => m.id === assistantMsgId ? { ...m, text: finalResponseText } : m));
                    addStep('response', text);
                }

                if (!functionCalls || functionCalls.length === 0) {
                    break;
                }

                log('info', `Function calls detected: ${functionCalls.map((fc: any) => fc.name).join(', ')}`);
                addStep('status', `Executing ${functionCalls.length} tool${functionCalls.length > 1 ? 's' : ''}...`);

                contentHistory.push({
                    role: 'model',
                    parts
                });

                setMessages(prev => prev.map(m => m.id === assistantMsgId ? {
                    ...m,
                    thought: (cumulativeReasoning + '\nExecuting tools...').trim(),
                    toolTraces: [...executedTools]
                } : m));

                const functionResponseParts = [];
                let breakLoop = false;
                for (const call of functionCalls) {
                    abortIfStopped();
                    const toolStartedAt = Date.now();

                    const actionStepId = addStep('action', call.name, {
                        toolName: call.name,
                        toolArgs: call.args,
                        isActive: true
                    });

                    let toolResult;
                    try {
                        const { response, trace } = await withTimeout(
                            () => dispatchToolCall(call.name as string, call.args, createRunnerContext() as any),
                            TOOL_TIMEOUT_MS,
                            `Tool ${call.name}`
                        );
                        toolResult = response;
                        executedTools.push(trace);
                        
                        updateStep(actionStepId, { isActive: false, toolTrace: trace });
                        setMessages(prev => prev.map(m => m.id === assistantMsgId ? {
                            ...m,
                            toolTraces: [...executedTools]
                        } : m));

                        log(trace.success ? 'success' : 'warning', `Tool ${call.name} ${trace.success ? 'completed' : 'returned issue'} in ${(trace.durationMs / 1000).toFixed(1)}s`, {
                            outcome: trace.outcome
                        });
                    } catch (error: any) {
                        toolResult = { error: error.message };
                    }

                    if (toolResult?._breakLoop) {
                        if (toolResult.result) {
                            finalResponseText = toolResult.result;
                            setMessages(prev => prev.map(m => m.id === assistantMsgId ? { ...m, text: finalResponseText } : m));
                            addStep('response', toolResult.result);
                        }
                        breakLoop = true;
                        break;
                    }

                    if (toolResult?._screenshotForVision) {
                        functionResponseParts.push({
                            inlineData: {
                                mimeType: toolResult._screenshotForVision.mimeType,
                                data: toolResult._screenshotForVision.data
                            }
                        } as any);
                        delete toolResult._screenshotForVision;
                    }

                    const toolResultForModel = stripInternalToolFields(toolResult);

                    functionResponseParts.push({
                        functionResponse: {
                            name: call.name,
                            response: toolResultForModel
                        }
                    });

                    if (toolResult?._middleware?.stopBatch) {
                        break;
                    }
                }

                if (breakLoop) break;
                contentHistory.push({
                    role: 'user',
                    parts: functionResponseParts
                });

                log('info', 'Sending tool outputs back to model...');
                turns++;
            }

            if (!finalResponseText.trim()) {
                finalResponseText = buildFallbackFinalResponse(
                    executedTools,
                    finalResponseText,
                    turns >= MAX_TURNS
                        ? 'Maximum tool-chain turns hit ho gaye thay'
                        : 'Model final text generate nahi kar saka'
                );
                setMessages(prev => prev.map(m => m.id === assistantMsgId ? { ...m, text: finalResponseText } : m));
            }

            if (!isRequestActive()) return null;
            log('info', 'Request summary', {
                provider: resolvedProvider,
                model: targetModel,
                durationMs: Date.now() - requestStartedAt,
                turns,
                tools: executedTools.map((tool) => ({
                    name: tool.name,
                    success: tool.success,
                    durationMs: tool.durationMs
                })),
                usedFallback: turns >= MAX_TURNS || !finalResponseText.trim()
            });
            setMessages(prev => prev.map(m => m.id === assistantMsgId ? { ...m, isStreaming: false } : m));
            log('success', 'Final response generated.');
            await reportManagedUsage();

            return finalResponseText;

        } catch (error: any) {
            if (error?.code === 'STOPPED_BY_USER' || error?.message === 'STOPPED_BY_USER') {
                return null;
            }

            console.error('[TextAgent] Error:', error);
            log('error', `Error processing request: ${error.message}`);
            const assistantMsgId = currentAssistantMsgIdRef.current;
            const robustErrorReply = `Task process ke darmiyan ruk gaya: ${error.message}. Main ne request ko safely stop karke final status de diya hai. Aap chahein to isi task ko dobara continue kar sakte hain.`;

            if (assistantMsgId) {
                setMessages(prev => prev.map(m => m.id === assistantMsgId ? {
                    ...m,
                    text: robustErrorReply,
                    isStreaming: false,
                    thought: (m.thought || '').trim() || 'Execution interrupted.'
                } : m));
            } else {
                setMessages(prev => [...prev, {
                    id: `${Date.now()}-err`,
                    role: 'assistant',
                    text: robustErrorReply,
                    timestamp: Date.now(),
                    source: 'chat'
                }]);
            }
            return robustErrorReply;
        } finally {
            if (activeRequestIdRef.current === requestId) {
                isProcessingRef.current = false;
                setIsProcessing(false);
                currentAssistantMsgIdRef.current = null;
            }
        }
    }, [
        messages,
        setMessages,
        electronAPI,
        log,
        thinkingEnabled,
        modelId,
        modelProvider,
        userProfile,
        markdownNotesPath,
        memories,
        onImageGenerated,
        onDiagramGenerated,
        onDashboardUpdated,
        onNotesUpdated,
        onTasksUpdated,
        onMemoriesUpdated,
        onYouTubePlay
    ]);

    return {
        processMessage,
        stopProcessing,
        isProcessing
    };
};
