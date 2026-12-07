//  Gemini Live Connection 
// Called by connect() in useGeminiLive.ts  sole voice provider.
// Pure async function  no React hooks inside.

import { GoogleGenAI, Modality, LiveServerMessage, StartSensitivity, EndSensitivity, MediaResolution, ThinkingLevel } from '@google/genai';
import { ConnectionStatus } from '../../types';
import { dispatchToolCall, handleBatchToolCalls } from '../../ai-tools/dispatcher';
import { decode, decodeAudioData, createBlob } from '../../lib/audio-helpers';
import {
    DIRECT_VOICE_EXEC_TIMEOUT_MS,
    DIRECT_VOICE_CHAIN_LIMIT_MESSAGE,
    DIRECT_VOICE_MAX_OUTPUT_CHARS,
    DIRECT_VOICE_MAX_TOOL_CALLS_PER_TURN,
} from '../../ai-tools/guardrails';
import {
    GEMINI_LIVE_MODEL,
    GEMINI_COMPRESSION_TRIGGER_TOKENS,
    GEMINI_COMPRESSION_TARGET_TOKENS,
    calculateGeminiLiveCostUsd,
} from './constants';
import { ConnectContext } from './connectTypes';
import { buildVoiceBootstrapTurns, formatRecentHistoryForPrompt } from './utils';
import {
    getVoiceAssistantSystemInstruction,
    getVoiceAssistantTools,
} from '../../config/voice-assistant-config';
import { VoiceSessionBootstrapState } from '../../types/gemini-live';
import { classifyLiveError, redactSensitiveKeys } from '../../lib/live-error-classifier';
import { buildSoulPrompt } from '../../services/soul/buildSoulPrompt';
import { loadActiveCompanion } from '../../services/soul/loadActiveCompanion';
import { geminiVoiceProvider } from '../../services/voice/voiceProvider';

const VOICE_BOOTSTRAP_AUDIO_GUARD_MS = 700;
const SAFE_SETUP_RETRY_DELAY_MS = 900;

function extractModalityTokens(details: any) {
    const result = { audio: 0, text: 0 };
    if (!Array.isArray(details)) return result;

    for (const detail of details) {
        const modality = String(detail?.modality || '').toUpperCase();
        const tokenCount = Number(detail?.tokenCount || 0);

        if (modality === 'AUDIO') result.audio += tokenCount;
        else if (modality === 'TEXT') result.text += tokenCount;
    }

    return result;
}
export const connectGemini = async (ctx: ConnectContext, sessionID: number): Promise<void> => {
    const {
        setError, setStatus, setMessages, setCurrentInput, setCurrentOutput,
        setCurrentThought, setIsThinking, setIsMicMuted, setVoiceRequestsRemaining,
        sessionRef, audioContextInputRef, audioContextOutputRef,
        outputAnalyserRef, inputAnalyserRef, nextStartTimeRef, sourcesRef, micStreamRef,
        isConnectingRef, reconnectAttemptsRef,
        isManagedTokenRef, managedCostRemainingUsdRef, estimatedSessionCostUsdRef, voiceCostLimitReachedRef,
        sessionVoiceRequestsCountRef, unsyncedVoiceRequestsRef,
        pendingBillableVoiceRequestIdRef, countedVoiceRequestIdsRef, unsyncedVoiceRequestIdsRef,
        thinkingEnabledRef, currentAssistantMsgIdRef, currentTurnHasThinkingRef,
        shouldSendContinueRef, pendingRecoveryMessageRef,
        isManualDisconnectRef,
        attachedFilesRef, mainAssistantModelRef, voiceAssistantModeRef, currentToolCallsInTurnRef, currentDelegationsInTurnRef,
        liveSessionReadyRef, liveSetupFallbackAttemptedRef, pendingLiveClientContentQueueRef,
        voiceSessionBootstrapStateRef, sessionResumptionHandleRef, selectedMicIdRef,
        addLog, cleanup, connect, sendVoiceClientContent, handleAutoReconnect, syncVoiceUsage,
        setVoiceSessionBootstrapState, setVoiceBootstrapMetrics,
        userProfile,
        onSpeakingChanged, onVisualizingChanged, onImageGenerated, onDiagramGenerated,
        onMemoriesUpdated, onDashboardUpdated, onNotesUpdated, onTasksUpdated, onYouTubePlay,
        onMicStatusChange, onClassifiedError,
        electronAPI,
    } = ctx;

    const voiceAssistantMode = 'unified' as const;
    const safeSetupMode = liveSetupFallbackAttemptedRef.current;
    const storedVoiceName = String(localStorage.getItem('GEMINI_VOICE_NAME') || 'Charon').trim();
    const activeCompanion = await loadActiveCompanion(electronAPI, 'voice');
    const resolvedVoiceName = safeSetupMode
        ? 'Charon'
        : geminiVoiceProvider.resolveVoiceName(activeCompanion.persona?.voice, storedVoiceName);

    managedCostRemainingUsdRef.current = null;
    estimatedSessionCostUsdRef.current = 0;
    voiceCostLimitReachedRef.current = false;
    liveSessionReadyRef.current = false;
    const resumeHandle = sessionResumptionHandleRef.current;
    const initialSessionBootstrapState: VoiceSessionBootstrapState = resumeHandle
        ? 'resumed'
        : sessionID > 1
            ? 'fallback_rehydrated'
            : 'fresh';
    voiceSessionBootstrapStateRef.current = initialSessionBootstrapState;
    setVoiceSessionBootstrapState(initialSessionBootstrapState);
    // Get credentials securely
    let apiKey = '';
    isManagedTokenRef.current = false;
    setVoiceRequestsRemaining(null);
    const activeLiveModel = (mainAssistantModelRef.current || GEMINI_LIVE_MODEL).trim();
    apiKey = await electronAPI.invoke('get-gemini-token');
    addLog('info', `Voice route selected: byok-direct | Model: ${activeLiveModel} | Auth: gemini-api-key`);
    if (!apiKey) {
        const missingErr = new Error('Gemini API key required for direct voice mode. Add it in Settings > API.');
        onClassifiedError?.(classifyLiveError(missingErr));
        throw missingErr;
    }
    addLog('success', 'Voice AI: BYOK direct route locked with stored Gemini API key.');

    // 1. Initialize Audio Contexts
    const inputCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
    const outputCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });

    await inputCtx.resume();
    await outputCtx.resume();

    audioContextInputRef.current = inputCtx;
    audioContextOutputRef.current = outputCtx;

    const outAnalyser = outputCtx.createAnalyser();
    outAnalyser.fftSize = 256;
    outAnalyser.connect(outputCtx.destination);
    outputAnalyserRef.current = outAnalyser;

    const inAnalyser = inputCtx.createAnalyser();
    inAnalyser.fftSize = 256;
    inputAnalyserRef.current = inAnalyser;

    // 2. Get Microphone (non-fatal: fall back to text-only Live mode if missing or denied)
    let stream: MediaStream | null = null;
    try {
        const micId = selectedMicIdRef?.current?.trim();
        const audioConstraint: MediaTrackConstraints | boolean = micId
            ? { deviceId: { exact: micId } }
            : true;
        stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraint });
        micStreamRef.current = stream;
        onMicStatusChange?.('ready');
    } catch (micErr: any) {
        const classifiedMic = classifyLiveError(micErr);
        const micState = classifiedMic.category === 'mic_denied' ? 'denied' : 'missing';
        micStreamRef.current = null;
        setIsMicMuted(true);
        onMicStatusChange?.(micState, classifiedMic.userMessage);
        addLog('warning', `${classifiedMic.userMessage} ${classifiedMic.actionHint}`);
    }

    const secureNotesPath = await electronAPI.invoke('get-notes-path');
    if (!secureNotesPath || typeof secureNotesPath !== 'string') {
        setError('System Error: Could not resolve file storage path.');
        setStatus(ConnectionStatus.DISCONNECTED);
        isConnectingRef.current = false;
        return;
    }

    let voiceBootstrapContent: { user?: string, memory?: string } | undefined;
    try {
        const bootstrapData = await electronAPI.invoke('read-bootstrap-files');
        if (bootstrapData) {
            voiceBootstrapContent = {
                user: bootstrapData.user || undefined,
                memory: bootstrapData.memory || undefined,
            };
        }
    } catch (e) { }

    // Fetch enabled skills for voice session
    let enabledSkills: Array<{ name: string; description: string }> = [];
    try {
        const skillsResult = await electronAPI.invoke('skills-get-all');
        if (skillsResult?.skills) {
            enabledSkills = skillsResult.skills
                .filter((s: any) => s.enabled)
                .map((s: any) => ({ name: s.name, description: s.description || '' }));
        }
    } catch (e) { }

    // Compute recent messages early so they can be included in system prompt
    const recentMessagesForPrompt = (ctx.messagesRef.current?.length > 0)
        ? ctx.messagesRef.current
        : (ctx.initialHistoryRef.current || []);
    const recentHistoryText = formatRecentHistoryForPrompt(recentMessagesForPrompt, 15, 8000);

    let soulBlock = '';
    try {
        const soulRes = await electronAPI.invoke('read-soul');
        if (soulRes?.raw || activeCompanion.block) {
            soulBlock = buildSoulPrompt(soulRes?.raw, 'voice', activeCompanion.block);
        }
    } catch { /* Soul is optional — fallback to default behavior */ }

    const isGemini25Live = activeLiveModel.includes('2.5');

    const config: any = {
        responseModalities: [Modality.AUDIO],
        mediaResolution: MediaResolution.MEDIA_RESOLUTION_LOW,
        speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: resolvedVoiceName } },
        },
        realtimeInputConfig: {
            automaticActivityDetection: {
                startOfSpeechSensitivity: StartSensitivity.START_SENSITIVITY_LOW,
                endOfSpeechSensitivity: EndSensitivity.END_SENSITIVITY_HIGH,
                silenceDurationMs: 800,
            }
        },
        tools: getVoiceAssistantTools(voiceAssistantMode) as any,
        systemInstruction: getVoiceAssistantSystemInstruction(
            voiceAssistantMode,
            {
                userProfile,
                initialHistory: [],
                thinkingEnabled: thinkingEnabledRef.current,
                verifiedNotesPath: secureNotesPath,
                memories: ctx.memoriesRef.current || [],
                skills: enabledSkills,
                recentHistory: recentHistoryText,
                bootstrapContent: voiceBootstrapContent,
                soulBlock,
            }
        ),
    };
    if (!safeSetupMode) {
        config.thinkingConfig = {
            includeThoughts: true,
            thinkingLevel: thinkingEnabledRef.current ? ThinkingLevel.LOW : ThinkingLevel.MINIMAL
        };
        config.contextWindowCompression = {
            triggerTokens: GEMINI_COMPRESSION_TRIGGER_TOKENS,
            slidingWindow: {
                targetTokens: GEMINI_COMPRESSION_TARGET_TOKENS
            }
        };
        config.outputAudioTranscription = {};
        config.inputAudioTranscription = {};
        if (isGemini25Live && activeCompanion.settings.affectiveDialog) {
            config.enableAffectiveDialog = true;
        }
        if (isGemini25Live) {
            config.proactivity = { proactiveAudio: activeCompanion.settings.proactiveAudio };
        }
    } else {
        addLog('warning', 'Live setup compatibility mode active. Optional setup fields temporarily reduced.');
    }
    // 3. Initialize AI connection
    const ai = new GoogleGenAI({ apiKey });
    const connectWithConfig = async (sessionConfig: typeof config) => {
        return ai.live.connect({
            model: activeLiveModel,
            config: sessionConfig,
            callbacks: {
                onmessage: (msg: any) => (sessionRef.current as any)?._onmessage?.(msg),
                onerror: (err: any) => (sessionRef.current as any)?._onerror?.(err),
                onclose: (ev: any) => (sessionRef.current as any)?._onclose?.(ev),
            }
        }) as Promise<any>;
    };

    let session: any;
    try {
        session = await connectWithConfig(
            resumeHandle && !safeSetupMode
                ? {
                    ...config,
                    sessionResumption: { handle: resumeHandle },
                }
                : config
        );
    } catch (error: any) {
        const errorMessage = String(error?.message || error || '');
        const resumeRejected = Boolean(resumeHandle)
            && /(resume|resum|handle|session).*?(invalid|expired|not found|unsupported)|invalid argument/i.test(errorMessage);

        if (!resumeRejected) {
            throw error;
        }

        sessionResumptionHandleRef.current = null;
        voiceSessionBootstrapStateRef.current = 'fallback_rehydrated';
        setVoiceSessionBootstrapState('fallback_rehydrated');
        addLog('warning', 'Stored Live session resume handle was rejected. Falling back to local rehydration.', {
            error: errorMessage,
        });
        session = await connectWithConfig(config);
    }
    if (sessionID !== ctx.currentSessionIDRef.current) {
        session.close();
        return;
    }

    sessionRef.current = session;
    reconnectAttemptsRef.current = 0;
    currentToolCallsInTurnRef.current = 0;
    currentDelegationsInTurnRef.current = 0;
    addLog('info', 'Cortexa Live socket open hai. Server setup confirmation ka wait ho raha hai.');

    // 4. Bind Handlers & Start Streaming
    // Tracks whether current turn had actual audio/voice output (not just tool calls)
    let currentTurnHadVoiceOutput = false;
    let sessionTurnCounter = 0;
    const processedToolCallKeys = new Set<string>();
    const processedToolCallOrder: string[] = [];
    const inFlightToolCallKeys = new Set<string>();
    const rememberProcessedToolCallKey = (key: string) => {
        if (processedToolCallKeys.has(key)) return;
        processedToolCallKeys.add(key);
        processedToolCallOrder.push(key);

        if (processedToolCallOrder.length > 200) {
            const staleKey = processedToolCallOrder.shift();
            if (staleKey) {
                processedToolCallKeys.delete(staleKey);
            }
        }
    };
    const getToolCallKey = (call: any) => {
        const explicitId = typeof call?.id === 'string' ? call.id.trim() : '';
        if (explicitId) return explicitId;

        const callName = String(call?.name || '').trim();
        const serializedArgs = JSON.stringify(call?.args || {});
        return `${sessionTurnCounter}:${callName}:${serializedArgs}`;
    };
    const commitPendingBillableVoiceRequest = () => {
        if (!isManagedTokenRef.current || !currentTurnHadVoiceOutput || !pendingBillableVoiceRequestIdRef.current) {
            return false;
        }

        const activeRequestId = pendingBillableVoiceRequestIdRef.current;
        pendingBillableVoiceRequestIdRef.current = null;

        if (!countedVoiceRequestIdsRef.current.has(activeRequestId)) {
            countedVoiceRequestIdsRef.current.add(activeRequestId);
            sessionVoiceRequestsCountRef.current += 1;
            unsyncedVoiceRequestIdsRef.current.add(activeRequestId);
            unsyncedVoiceRequestsRef.current = unsyncedVoiceRequestIdsRef.current.size;
        }

        return true;
    };

    const onMessage = async (message: LiveServerMessage) => {
        if (sessionID !== ctx.currentSessionIDRef.current) return;

        if (message.setupComplete && !liveSessionReadyRef.current) {
            liveSessionReadyRef.current = true;
            liveSetupFallbackAttemptedRef.current = false;
            isConnectingRef.current = false;
            setStatus(ConnectionStatus.CONNECTED);
            addLog('success', 'Cortexa Live setup confirmed');

            if (pendingLiveClientContentQueueRef.current.length > 0 && sessionRef.current) {
                const queuedItems = [...pendingLiveClientContentQueueRef.current];
                pendingLiveClientContentQueueRef.current = [];
                queuedItems.forEach(({ payload }) => {
                    try {
                        sessionRef.current?.sendClientContent(payload);
                    } catch (error) {
                        addLog('warning', 'Queued client content flush nahi ho saka.', error);
                    }
                });
            }
        }

        if (message.sessionResumptionUpdate) {
            const nextHandle = String(message.sessionResumptionUpdate.newHandle || '').trim();
            if (nextHandle) {
                sessionResumptionHandleRef.current = nextHandle;
            }
        }

        if (message.goAway?.timeLeft) {
            addLog('info', 'Gemini Live requested an upcoming socket rotation. Session resumption is armed.', {
                timeLeft: message.goAway.timeLeft,
                resumable: Boolean(sessionResumptionHandleRef.current),
            });
        }

        // â”€â”€ Usage Metadata Logging (from proxy or direct) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        const um = (message as any).usageMetadata;
        if (um && message.serverContent?.turnComplete) {
            if (isManagedTokenRef.current && managedCostRemainingUsdRef.current !== null && !voiceCostLimitReachedRef.current) {
                const promptDetails = extractModalityTokens(um.promptTokensDetails);
                const responseDetails = extractModalityTokens(um.responseTokensDetails);
                const turnEstimatedCostUsd = calculateGeminiLiveCostUsd({
                    inputAudioTokens: promptDetails.audio,
                    outputAudioTokens: responseDetails.audio,
                    inputTextTokens: promptDetails.text,
                    outputTextTokens: responseDetails.text,
                });

                estimatedSessionCostUsdRef.current += turnEstimatedCostUsd;

                if (estimatedSessionCostUsdRef.current >= managedCostRemainingUsdRef.current) {
                    voiceCostLimitReachedRef.current = true;
                    micStreamRef.current?.getAudioTracks().forEach((track) => {
                        track.enabled = false;
                    });
                    setIsMicMuted(true);
                    addLog(
                        'warning',
                        'Voice cost limit reached. Finishing current response before closing session.',
                        {
                            turnEstimatedCostUsd: turnEstimatedCostUsd.toFixed(6),
                            estimatedSessionCostUsd: estimatedSessionCostUsdRef.current.toFixed(6),
                            remainingBudgetUsd: managedCostRemainingUsdRef.current.toFixed(6),
                        }
                    );
                }
            }

            sessionTurnCounter++;
            // Log cost estimate every 5 turns to avoid spam
            if (sessionTurnCounter % 5 === 0 || sessionTurnCounter === 1) {
                const promptTokens = um.promptTokenCount || 0;
                const responseTokens = um.responseTokenCount || 0;
                addLog('info', `[Usage] Turn ${sessionTurnCounter} | Prompt: ${promptTokens} | Response: ${responseTokens} tokens`);
            }
        }

        const modelTurnParts = message.serverContent?.modelTurn?.parts || [];

        for (const part of modelTurnParts) {
            const base64Audio = part?.inlineData?.data;
            if (!base64Audio || !audioContextOutputRef.current) continue;

            currentTurnHadVoiceOutput = true;
            setIsThinking(false);
            onSpeakingChanged?.(true);
            const octx = audioContextOutputRef.current;
            if (octx.state === 'suspended') await octx.resume();

            nextStartTimeRef.current = Math.max(nextStartTimeRef.current, octx.currentTime);

            try {
                const audioBuffer = await decodeAudioData(decode(base64Audio), octx, 24000, 1);
                const source = octx.createBufferSource();
                source.buffer = audioBuffer;
                source.connect(outputAnalyserRef.current!);

                source.addEventListener('ended', () => {
                    sourcesRef.current.delete(source);
                    if (sourcesRef.current.size === 0) {
                        onSpeakingChanged?.(false);
                    }
                });

                source.start(nextStartTimeRef.current);
                nextStartTimeRef.current += audioBuffer.duration;
                sourcesRef.current.add(source);
            } catch (err) {
                console.error("Error playing audio chunk:", err);
            }
        }

        // Interruption handling
        if (message.serverContent?.interrupted) {
            sourcesRef.current.forEach(s => { try { s.stop(); } catch (e) { } });
            sourcesRef.current.clear();
            nextStartTimeRef.current = 0;
            onSpeakingChanged?.(false);
            setIsThinking(false);
            setCurrentThought('');
            setCurrentInput('');
            setCurrentOutput('');
            currentAssistantMsgIdRef.current = null;
            pendingBillableVoiceRequestIdRef.current = null;
            currentToolCallsInTurnRef.current = 0;
            currentDelegationsInTurnRef.current = 0;
        }

        // Text / Thought Processing
        if (modelTurnParts.length > 0) {
            const textDeltas: string[] = [];

            modelTurnParts.forEach(part => {
                if (part.thought && part.text && thinkingEnabledRef.current) {
                    if (!currentTurnHasThinkingRef.current) {
                        setCurrentThought('');
                        currentTurnHasThinkingRef.current = true;
                        currentAssistantMsgIdRef.current = `live-a-${Date.now()}`;
                    }
                    setIsThinking(true);
                    const thoughtText = part.text as string;
                    setCurrentThought(prev => {
                        const newThought = prev.endsWith(thoughtText) ? prev : prev + (prev ? " " : "") + thoughtText;
                        if (currentAssistantMsgIdRef.current) {
                            setMessages(msgs => {
                                const idx = msgs.findIndex(m => m.id === currentAssistantMsgIdRef.current);
                                if (idx !== -1) {
                                    const updated = [...msgs];
                                    updated[idx] = { ...updated[idx], thought: newThought, isStreaming: true, source: 'voice' };
                                    return updated;
                                }
                                return [...msgs, { id: currentAssistantMsgIdRef.current!, role: 'assistant', text: '', thought: newThought, timestamp: Date.now(), isStreaming: true, source: 'voice' }];
                            });
                        }
                        return newThought;
                    });
                    return;
                }

                if (part.text) {
                    textDeltas.push(part.text);
                }
            });

            if (!message.serverContent?.outputTranscription && textDeltas.length > 0) {
                const combinedText = textDeltas.join('');
                currentTurnHadVoiceOutput = true;
                if (!currentAssistantMsgIdRef.current) currentAssistantMsgIdRef.current = `live-a-${Date.now()}`;
                setCurrentOutput(prev => {
                    const newOutput = prev.endsWith(combinedText) ? prev : prev + combinedText;
                    setMessages(msgs => {
                        const idx = msgs.findIndex(m => m.id === currentAssistantMsgIdRef.current);
                        if (idx !== -1) {
                            const updated = [...msgs];
                            updated[idx] = { ...updated[idx], text: newOutput, isStreaming: true, source: 'voice' };
                            return updated;
                        }
                        return [...msgs, { id: currentAssistantMsgIdRef.current!, role: 'assistant', text: newOutput, timestamp: Date.now(), isStreaming: true, source: 'voice' }];
                    });
                    return newOutput;
                });
            }
        }

        // Transcriptions
        if (message.serverContent?.inputTranscription) {
            const inputText = message.serverContent.inputTranscription.text;
            if (inputText) {
                setCurrentInput(prev => prev + inputText);
            }
        }

        if (message.serverContent?.outputTranscription) {
            const text = message.serverContent.outputTranscription.text;
            if (text) {
                currentTurnHadVoiceOutput = true;
                if (!currentAssistantMsgIdRef.current) currentAssistantMsgIdRef.current = `live-a-${Date.now()}`;
                setCurrentOutput(prev => {
                    const newOutput = prev + text;
                    setMessages(msgs => {
                        const idx = msgs.findIndex(m => m.id === currentAssistantMsgIdRef.current);
                        if (idx !== -1) {
                            const updated = [...msgs];
                            updated[idx] = { ...updated[idx], text: newOutput, isStreaming: true, source: 'voice' };
                            return updated;
                        } else {
                            return [...msgs, { id: currentAssistantMsgIdRef.current!, role: 'assistant', text: newOutput, timestamp: Date.now(), isStreaming: true, source: 'voice' }];
                        }
                    });
                    return newOutput;
                });
            }
        }

        // Turn Complete & Usage Tracking
        if (message.serverContent?.turnComplete) {
            setIsThinking(false);
            currentTurnHasThinkingRef.current = false;
            currentToolCallsInTurnRef.current = 0;
            currentDelegationsInTurnRef.current = 0;

            // Only count as a billable request if AI actually gave voice/audio output
            // Tool call intermediate turns (no audio) are NOT counted
            if (commitPendingBillableVoiceRequest()) {
                // Sync every 3 billable requests  balances Supabase free tier load vs limit accuracy.
                if (unsyncedVoiceRequestsRef.current >= 3) {
                    const requestIdsToSync = Array.from(unsyncedVoiceRequestIdsRef.current);
                    syncVoiceUsage(requestIdsToSync).then(remaining => {
                        if (remaining !== false) {
                            unsyncedVoiceRequestIdsRef.current.clear();
                            unsyncedVoiceRequestsRef.current = 0;
                            if (remaining <= 0) {
                                addLog('warning', 'Voice limit khatam ho gayi. Session band ho rahi hai.');
                                setError('Aapki voice AI requests ki monthly limit khatam ho chuki hai. Please upgrade karein.');
                                cleanup();
                            }
                        }
                    });
                }
            }
            currentTurnHadVoiceOutput = false; // Reset for next turn

            const msgId = currentAssistantMsgIdRef.current;
            currentAssistantMsgIdRef.current = null;

            setCurrentInput(val => {
                const cleanVal = val?.trim();
                if (cleanVal) {
                    setMessages(msgs => {
                        if (msgs.some(m => m.role === 'user' && m.text.trim() === cleanVal && (Date.now() - m.timestamp < 3000))) return msgs;
                        const newUserMsg = { id: `${Date.now()}-u`, role: 'user' as const, text: cleanVal, timestamp: Date.now(), source: 'voice' as const };
                        const lastMsg = msgs[msgs.length - 1];
                        if (lastMsg && lastMsg.role === 'assistant') {
                            const newMsgs = [...msgs];
                            newMsgs.splice(newMsgs.length - 1, 0, newUserMsg);
                            return newMsgs;
                        }
                        return [...msgs, newUserMsg];
                    });
                }
                return '';
            });

            setCurrentThought(finalThought => {
                setCurrentOutput(val => {
                    setMessages(msgs => {
                        const idx = msgs.findIndex(m => m.id === msgId);
                        if (idx !== -1) {
                            const updated = [...msgs];
                            updated[idx] = { ...updated[idx], isStreaming: false, thought: finalThought || updated[idx].thought };
                            return updated;
                        }
                        return msgs;
                    });
                    return '';
                });
                return '';
            });

            if (voiceCostLimitReachedRef.current) {
                addLog('warning', 'Voice budget exhausted. Closing session and showing limit popup.');
                setError('Voice AI limit reached');
                cleanup();
                return;
            }
        }

        // Tool Calls
        if (message.toolCall) {
            const rawCalls = Array.isArray(message.toolCall.functionCalls)
                ? message.toolCall.functionCalls
                : [];

            if (rawCalls.length > 0) {
                const reservedToolCallKeys: string[] = [];
                const calls = rawCalls.filter((call: any) => {
                    const key = getToolCallKey(call);
                    if (!key) return true;

                    if (processedToolCallKeys.has(key) || inFlightToolCallKeys.has(key)) {
                        return false;
                    }

                    inFlightToolCallKeys.add(key);
                    reservedToolCallKeys.push(key);
                    return true;
                });

                const skippedDuplicates = rawCalls.length - calls.length;
                if (skippedDuplicates > 0) {
                    addLog(
                        'warning',
                        `Skipped ${skippedDuplicates} duplicate tool call${skippedDuplicates > 1 ? 's' : ''} from Gemini Live.`
                    );
                }

                if (calls.length === 0) {
                    return;
                }

                // Ensure an assistant message exists to attach tool traces to
                if (!currentAssistantMsgIdRef.current) {
                    currentAssistantMsgIdRef.current = `live-a-${Date.now()}`;
                    const toolNames = calls.map((c: any) => c.name).filter(Boolean).join(', ');
                    setMessages(msgs => [...msgs, {
                        id: currentAssistantMsgIdRef.current!,
                        role: 'assistant' as const,
                        text: '',
                        timestamp: Date.now(),
                        isStreaming: true,
                        source: 'voice' as const,
                        toolCalls: calls,
                        toolTraces: [],
                    }]);
                    addLog('tool', `ðŸ”§ Executing: ${toolNames}`);
                }

                const traceMsgId = currentAssistantMsgIdRef.current;

                try {
                    const traces = await handleBatchToolCalls(calls, session, {
                        addLog, onVisualizingChanged, onImageGenerated, onDiagramGenerated, onMemoriesUpdated,
                        selectedModel: mainAssistantModelRef.current, onDashboardUpdated, onNotesUpdated, onTasksUpdated,
                        electronAPI, apiKey, onYouTubePlay, getAttachedFiles: () => attachedFilesRef.current, cleanup,
                        getRecentMessages: () => ctx.messagesRef.current || ctx.initialHistoryRef.current || [],
                        sendOpenRouterChat: ctx.sendOpenRouterChat, stopOpenRouterChat: ctx.stopOpenRouterChat,
                        executionProfile: 'voice_unified',
                        voiceAssistantMode: 'unified',
                        currentToolCallCount: currentToolCallsInTurnRef,
                        maxToolCalls: DIRECT_VOICE_MAX_TOOL_CALLS_PER_TURN,
                        toolCallLimitMessage: DIRECT_VOICE_CHAIN_LIMIT_MESSAGE,
                        allowRawToolData: false,
                        supplementalContentEmitter: async (content) => {
                            sendVoiceClientContent(content.payload, {
                                usageType: content.usageType || 'non_billable_system'
                            });
                        },
                        currentToolCallsInTurn: currentToolCallsInTurnRef,
                        maxToolCallsPerTurn: DIRECT_VOICE_MAX_TOOL_CALLS_PER_TURN,
                        currentDelegationsInTurn: currentDelegationsInTurnRef,
                        maxDelegationsPerTurn: 1,
                        maxToolOutputChars: DIRECT_VOICE_MAX_OUTPUT_CHARS,
                        runtimeTimeoutMs: DIRECT_VOICE_EXEC_TIMEOUT_MS,
                        onSkillLoaded: () => {
                            addLog('info', ' Skill Loaded. Restarting session...');
                            setMessages(curr => {
                                const lastUser = [...curr].reverse().find(m => m.role === 'user');
                                if (lastUser?.text) pendingRecoveryMessageRef.current = lastUser.text;
                                return curr;
                            });
                            shouldSendContinueRef.current = true;
                            cleanup();
                            sessionRef.current = null;
                            setTimeout(connect, 1200);
                        }
                    });

                    if (traces && traces.length > 0) {
                        setMessages(prev => {
                            return prev.map(m => m.id === traceMsgId ? { ...m, toolCalls: calls, toolTraces: [...(m.toolTraces || []), ...traces] } : m);
                        });
                    }
                } finally {
                    reservedToolCallKeys.forEach((key) => {
                        inFlightToolCallKeys.delete(key);
                        rememberProcessedToolCallKey(key);
                    });
                }
            }
        }
    };

    const onError = (e: any) => {
        const errorMessage = redactSensitiveKeys(e?.message || String(e || ''));
        const classified = classifyLiveError(e);
        const setupRejected = !liveSessionReadyRef.current && classified.category === 'unsupported_config';
        if (setupRejected && !liveSetupFallbackAttemptedRef.current) {
            liveSetupFallbackAttemptedRef.current = true;
            sessionResumptionHandleRef.current = null;
            addLog('warning', `Live setup rejected (${errorMessage}). Retrying with safe compatibility config...`);
            cleanup();
            setTimeout(() => {
                if (!isManualDisconnectRef.current) {
                    connect();
                }
            }, SAFE_SETUP_RETRY_DELAY_MS);
            return;
        }

        onClassifiedError?.(classified);
        addLog('error', `Session Error (${classified.category}): ${classified.userMessage}`, {
            detail: errorMessage,
        });
        console.error('[CORTEXA-CRITICAL] Session Error:', errorMessage);
        commitPendingBillableVoiceRequest();
        setError(classified.userMessage);
        cleanup();
        handleAutoReconnect({ ...e, message: errorMessage, classified });
    };

    const onClose = (e: any) => {
        const closeCode = typeof e?.code === 'number' ? e.code : undefined;
        const reasonText = redactSensitiveKeys(e?.reason || '');
        const reason = reasonText || `Code: ${closeCode ?? 'unknown'}`;
        const classified = classifyLiveError(reasonText || `WebSocket closed (${closeCode ?? 'unknown'})`, closeCode);
        const setupRejected = !liveSessionReadyRef.current && classified.category === 'unsupported_config';
        if (setupRejected && !liveSetupFallbackAttemptedRef.current) {
            addLog('warning', `Session setup rejected (${reason}). Retrying with safe compatibility config...`);
            liveSetupFallbackAttemptedRef.current = true;
            sessionResumptionHandleRef.current = null;
            cleanup();
            setTimeout(() => {
                if (!isManualDisconnectRef.current) {
                    connect();
                }
            }, SAFE_SETUP_RETRY_DELAY_MS);
            return;
        }

        addLog('warning', `Session Closed (code=${closeCode ?? 'n/a'}): ${reason}`);
        commitPendingBillableVoiceRequest();
        cleanup();
        const isGeminiSessionEnded = closeCode === 1000 && reasonText === 'Gemini session ended';
        if (closeCode !== 1000 || isGeminiSessionEnded) {
            onClassifiedError?.(classified);
            handleAutoReconnect({ code: closeCode, reason: reasonText, message: reason, classified });
        }
    };
    // Attach to session
    (session as any)._onmessage = onMessage;
    (session as any)._onerror = onError;
    (session as any)._onclose = onClose;

    const recentMessages = recentMessagesForPrompt;
    const bootstrapPayload = buildVoiceBootstrapTurns({
        userProfile,
        bootstrapUser: voiceBootstrapContent?.user,
        memoryFile: voiceBootstrapContent?.memory,
        recentMessages,
        mode: voiceAssistantMode,
    });
    setVoiceBootstrapMetrics({
        totalTokens: bootstrapPayload.tokenCount,
        memoryTokens: bootstrapPayload.memoryTokenCount,
        restoreTokens: bootstrapPayload.restoreTokenCount,
        replayTokens: bootstrapPayload.replayTokenCount,
        replayTurns: bootstrapPayload.replayTurnCount,
    });

    let bootstrapRealtimeUnlockAt = 0;
    if (stream) {
        stream.getAudioTracks().forEach((track) => {
            track.enabled = true;
        });
        setIsMicMuted(false);
    } else {
        setIsMicMuted(true);
    }
    if (bootstrapPayload.turns.length > 0 && initialSessionBootstrapState !== 'resumed') {
        addLog(
            'info',
            `Voice bootstrap prepared for ${initialSessionBootstrapState} session via system prompt hydration.`,
            {
                recentMessageCount: recentMessages.length,
                totalTokens: bootstrapPayload.tokenCount,
                memoryTokens: bootstrapPayload.memoryTokenCount,
                restoreTokens: bootstrapPayload.restoreTokenCount,
                replayTokens: bootstrapPayload.replayTokenCount,
                replayTurns: bootstrapPayload.replayTurnCount,
                hasMemoryNote: bootstrapPayload.hasMemoryNote,
                hasRestoreNote: bootstrapPayload.hasRestoreNote,
            }
        );
    }

    // Recover if needed
    if (shouldSendContinueRef.current) {
        shouldSendContinueRef.current = false;
        pendingRecoveryMessageRef.current = null;
        setTimeout(() => {
            const text = bootstrapPayload.turns.length > 0
                ? 'Resume from the restored conversation state and continue the interrupted task.'
                : 'Continue from the last interrupted point.';
            sendVoiceClientContent(
                { turns: [{ role: 'user', parts: [{ text }] }], turnComplete: true },
                { usageType: 'non_billable_system' }
            );
        }, 1500);
    }

    // Microphone Link
    if (inputCtx && stream) {
        const activeStream = stream;
        const source = inputCtx.createMediaStreamSource(activeStream);
        const scriptProcessor = inputCtx.createScriptProcessor(512, 1, 1);
        source.connect(inAnalyser);
        scriptProcessor.onaudioprocess = (e) => {
            if (sessionID !== ctx.currentSessionIDRef.current) return;
            if (voiceCostLimitReachedRef.current) return;
            if (bootstrapRealtimeUnlockAt > Date.now()) return;
            if (!liveSessionReadyRef.current) return;
            if (activeStream.getAudioTracks().every((track) => !track.enabled)) return;
            const pcmBlob = createBlob(e.inputBuffer.getChannelData(0));
            session.sendRealtimeInput({ audio: pcmBlob });
        };
        source.connect(scriptProcessor);
        scriptProcessor.connect(inputCtx.destination);
    }
};

