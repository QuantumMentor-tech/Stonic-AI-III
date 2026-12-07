import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import { decode, decodeAudioData } from '../lib/audio-helpers';
import { Message, ConnectionStatus, ToolTrace } from '../types';
import { SystemLog, UseGeminiLiveProps, VoiceSessionBootstrapState } from '../types/gemini-live';
import { getChatSystemInstruction } from '../config/gemini-config';
import { countTokens, pruneHistoryByTokens } from '../lib/token-utils';
import { getModelById } from '../config/models-config';
import { subscribeToAgentRuns, type ActiveBackgroundRun } from '../lib/background-agent-gateway';
import { getVoiceAssistantSystemInstruction } from '../config/voice-assistant-config';
import { VoiceAssistantMode } from '../config/voice-assistant-mode';

// Modular sub-modules
import {
  CHAT_CONTEXT_TOKEN_BUDGET,
  VOICE_BOOTSTRAP_MEMORY_MAX_TOKENS,
  VOICE_CONTEXT_BUDGET_GEMINI,
  ENABLE_LEGACY_HISTORY_SYNC,
  GEMINI_COMPRESSION_TRIGGER_TOKENS,
  GEMINI_COMPRESSION_TARGET_TOKENS,
  VOICE_RESTORE_NOTE_MAX_TOKENS,
  VOICE_REPLAY_MAX_TOKENS,
} from './gemini-live/constants';
import { buildVoiceBootstrapTurns } from './gemini-live/utils';
import { connectGemini } from './gemini-live/connectGemini';
import {
  ClassifiedLiveError,
  classifyLiveError,
  getExponentialBackoffMs,
  redactSensitiveKeys,
} from '../lib/live-error-classifier';

// Safely access electronAPI from window
const electronAPI = (window as any).electronAPI;

type VoiceTurnUsageType = 'billable_user' | 'non_billable_system';

type SendVoiceContentOptions = {
  createResponse?: boolean;
  usageType?: VoiceTurnUsageType;
  requestId?: string;
};

type TerminalDelegationEventType =
  | 'agent_run_completed'
  | 'agent_run_failed'
  | 'agent_run_cancelled';

type PendingDelegationCompletion = {
  run: ActiveBackgroundRun;
  eventType: TerminalDelegationEventType;
};

const PARENT_DELEGATION_CONTEXT_MAX_CHARS = 2200;

const compactDelegationContext = (value: string, maxChars = PARENT_DELEGATION_CONTEXT_MAX_CHARS) => {
  const normalized = String(value || '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (!normalized) return '';
  if (normalized.length <= maxChars) return normalized;

  const headBudget = Math.floor(maxChars * 0.72);
  const tailBudget = Math.max(180, Math.floor(maxChars * 0.2));
  const head = normalized.slice(0, headBudget).trim();
  const tail = normalized.slice(-tailBudget).trim();

  return `${head}\n\n[...verified child result truncated...]\n\n${tail}`;
};

const buildDelegationFeedbackMessage = (
  run: ActiveBackgroundRun,
  eventType: TerminalDelegationEventType
) => {
  const isFailure = eventType === 'agent_run_failed';
  const isCancelled = eventType === 'agent_run_cancelled';
  const statusPrefix = isCancelled
    ? 'Task cancelled.'
    : isFailure
      ? 'Task encountered an issue.'
      : 'Task completed successfully.';
  const resultSummary =
    run.summary || (isCancelled ? 'Task cancelled.' : isFailure ? 'Task failed.' : 'Task completed.');
  const verifiedContext = compactDelegationContext(run.parentContext || run.detail || resultSummary);
  const parentInstruction = isCancelled
    ? 'Tell the user the background task was cancelled and clarify what stopped.'
    : isFailure
      ? 'Treat the verified child result above as the worker\'s final answer. Explain clearly what failed or what was completed before the failure, and ask whether the user wants a retry.'
      : 'Treat the verified child result above as the worker\'s final answer. Clearly confirm that the delegated task is done and mention the important outcomes, file paths, links, or changes. Do not say you are unsure if the child already verified completion.';

  return [
    `[DELEGATION_COMPLETE] ${statusPrefix}`,
    `Summary:\n${resultSummary}`,
    verifiedContext ? `Verified child result:\n${verifiedContext}` : '',
    parentInstruction,
  ].filter(Boolean).join('\n\n');
};

export const useGeminiLive = ({
  onSpeakingChanged,
  onVisualizingChanged,
  onImageGenerated,
  onDiagramGenerated,
  onMemoriesUpdated,
  userProfile,
  initialHistory = [],
  onDashboardUpdated,
  onNotesUpdated,
  onTasksUpdated,
  onYouTubePlay,
  attachedFiles = [],
  mainAssistantModelId,
  markdownNotesPath,
  memories = [],
  onDelegateTask,
  stopOpenRouterChat,
  activeBackgroundRuns = [],
  voiceAssistantMode = 'unified'
}: UseGeminiLiveProps = {}) => {

  const checkAccess = useCallback(async (_action?: string) => ({
    isAllowed: true as const,
    reason: undefined as undefined | 'blocked' | 'expired' | 'limit_reached' | 'pending'
  }), []);

  const [status, setStatus] = useState<ConnectionStatus>(ConnectionStatus.DISCONNECTED);
  const [messages, setMessages] = useState<Message[]>(initialHistory);
  const [currentInput, setCurrentInput] = useState('');
  const [currentOutput, setCurrentOutput] = useState('');
  const [currentThought, setCurrentThought] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [isStreamingOpenRouter, setIsStreamingOpenRouter] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const [error, setError] = useState<string | null>(null);
  const thinkingEnabledRef = useRef(true);
  const [thinkingEnabled, setThinkingEnabledState] = useState(true);
  const currentAssistantMsgIdRef = useRef<string | null>(null);
  const currentTurnHasThinkingRef = useRef(false); // Track if current turn has received thinking
  const [logs, setLogs] = useState<SystemLog[]>([]);
  const [currentTokenUsage, setCurrentTokenUsage] = useState(0);
  const [chatContextUsage, setChatContextUsage] = useState(0);
  const [chatContextLimit, setChatContextLimit] = useState(CHAT_CONTEXT_TOKEN_BUDGET);
  const [voiceContextUsage, setVoiceContextUsage] = useState(0);
  const [voiceContextLimit] = useState(VOICE_CONTEXT_BUDGET_GEMINI);
  const [bootstrapContextUsage, setBootstrapContextUsage] = useState(0);
  const [bootstrapContextLimit] = useState(
    VOICE_BOOTSTRAP_MEMORY_MAX_TOKENS + VOICE_RESTORE_NOTE_MAX_TOKENS + VOICE_REPLAY_MAX_TOKENS
  );
  const [voiceBootstrapMetrics, setVoiceBootstrapMetrics] = useState({
    totalTokens: 0,
    memoryTokens: 0,
    restoreTokens: 0,
    replayTokens: 0,
    replayTurns: 0,
  });
  const [voiceSessionBootstrapState, setVoiceSessionBootstrapState] = useState<VoiceSessionBootstrapState>('fresh');
  const delegationActiveRef = useRef(false);
  const delegationResultRef = useRef<string | null>(null);
  const notifiedTerminalRunIdsRef = useRef<Set<string>>(new Set());
  const pendingDelegationCompletionsRef = useRef<Map<string, PendingDelegationCompletion>>(new Map());
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [micStatus, setMicStatus] = useState<'ready' | 'missing' | 'denied'>('ready');
  const [micNotice, setMicNotice] = useState<string | null>(null);
  const [audioInputDevices, setAudioInputDevices] = useState<Array<{ deviceId: string; label: string }>>([]);
  const [selectedMicId, setSelectedMicIdState] = useState<string>(() => localStorage.getItem('cortexa_selected_mic_id') || '');
  const selectedMicIdRef = useRef(selectedMicId);
  const [lastConnectionError, setLastConnectionError] = useState<ClassifiedLiveError | null>(null);
  const lastAppliedThinkingEnabledRef = useRef<boolean | null>(null);

  const setSelectedMicId = useCallback((deviceId: string) => {
    setSelectedMicIdState(deviceId);
    selectedMicIdRef.current = deviceId;
    localStorage.setItem('cortexa_selected_mic_id', deviceId);
  }, []);

  const refreshAudioDevices = useCallback(async () => {
    try {
      if (!navigator.mediaDevices?.enumerateDevices) return [];
      const devices = await navigator.mediaDevices.enumerateDevices();
      const mics = devices
        .filter((d) => d.kind === 'audioinput')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || `Microphone ${idx + 1}`,
        }));
      setAudioInputDevices(mics);

      // Check permission state if supported
      let permissionDenied = false;
      try {
        const perm = await navigator.permissions?.query?.({ name: 'microphone' as PermissionName });
        if (perm?.state === 'denied') permissionDenied = true;
      } catch {
        // permissions.query('microphone') not supported in all contexts
      }

      if (permissionDenied) {
        setMicStatus('denied');
      } else if (mics.length === 0) {
        setMicStatus('missing');
      } else {
        setMicStatus('ready');
      }

      // Fall back to default device if saved device is missing
      const currentSelected = selectedMicIdRef.current;
      if (currentSelected && !mics.some((m) => m.deviceId === currentSelected)) {
        setSelectedMicIdState('');
        selectedMicIdRef.current = '';
        localStorage.setItem('cortexa_selected_mic_id', '');
      }

      return mics;
    } catch {
      return [];
    }
  }, []);

  useEffect(() => {
    void refreshAudioDevices();
    const mediaDevices = navigator.mediaDevices;
    if (!mediaDevices?.addEventListener) return;
    const handleDeviceChange = () => {
      void refreshAudioDevices();
    };
    mediaDevices.addEventListener('devicechange', handleDeviceChange);
    return () => {
      mediaDevices.removeEventListener('devicechange', handleDeviceChange);
    };
  }, [refreshAudioDevices]);

  // Cortexa Voice Request limit tracking
  const [voiceRequestsRemaining, setVoiceRequestsRemaining] = useState<number | null>(null);
  const isManagedTokenRef = useRef(false);
  const managedCostRemainingUsdRef = useRef<number | null>(null);
  const estimatedSessionCostUsdRef = useRef(0);
  const voiceCostLimitReachedRef = useRef(false);
  const sessionVoiceRequestsCountRef = useRef(0);
  const unsyncedVoiceRequestsRef = useRef(0);
  const pendingBillableVoiceRequestIdRef = useRef<string | null>(null);
  const countedVoiceRequestIdsRef = useRef<Set<string>>(new Set());
  const unsyncedVoiceRequestIdsRef = useRef<Set<string>>(new Set());
  const voiceRequestSeqRef = useRef(0);
  const voiceAssistantModeRef = useRef<VoiceAssistantMode>(voiceAssistantMode);
  const currentToolCallsInTurnRef = useRef(0);
  const currentDelegationsInTurnRef = useRef(0);
  const liveSessionReadyRef = useRef(false);
  const liveSetupFallbackAttemptedRef = useRef(false);
  const pendingLiveClientContentQueueRef = useRef<Array<{ payload: any; options?: SendVoiceContentOptions }>>([]);
  const voiceSessionBootstrapStateRef = useRef<VoiceSessionBootstrapState>('fresh');
  const sessionResumptionHandleRef = useRef<string | null>(null);

  const syncVoiceUsage = useCallback(async (_requestsToDeduct: number | string[]): Promise<number | false> => {
    return false;
  }, []);

  // Reconnection Logic States (Senior Dev implementation)
  const isManualDisconnectRef = useRef(true);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const shouldSendContinueRef = useRef(false);
  const pendingRecoveryMessageRef = useRef<string | null>(null); // New: Track specific message for skill recovery

  // Connection Locking (Senior Dev implementation to prevent double voices)
  const isConnectingRef = useRef(false);
  const currentSessionIDRef = useRef(0);
  const connectRef = useRef<() => Promise<void> | void>(() => {});
  const cleanupRef = useRef<() => void>(() => {});
  const sendOpenRouterChatRef = useRef<any>(null);
  const activeDelegationRunRef = useRef(0);

  // Sync token usage (chat + voice context meters)
  useEffect(() => {
    const messageTokenSum = (list: Message[]) =>
      list.reduce((total, msg) => {
        const text = msg.text || (Array.isArray(msg.content) ? JSON.stringify(msg.content) : msg.content || '');
        return total + countTokens(String(text));
      }, 0);

    const mainAssistantModel = mainAssistantModelId ? getModelById(mainAssistantModelId) : null;
    const resolvedChatLimit = Math.min(CHAT_CONTEXT_TOKEN_BUDGET, mainAssistantModel?.contextWindow || CHAT_CONTEXT_TOKEN_BUDGET);
    setChatContextLimit(resolvedChatLimit);

    const chatSystemInstruction = getChatSystemInstruction(
      userProfile,
      [],
      thinkingEnabled,
      markdownNotesPath,
      memories
    );
    const prunedChatMessages = pruneHistoryByTokens(messages, resolvedChatLimit, chatSystemInstruction);
    const usedChatTokens = Math.min(
      resolvedChatLimit,
      countTokens(chatSystemInstruction) + messageTokenSum(prunedChatMessages)
    );
    setChatContextUsage(usedChatTokens);
    setCurrentTokenUsage(usedChatTokens); // Legacy UI compatibility

    const voiceSystemInstruction = getVoiceAssistantSystemInstruction(voiceAssistantMode, {
      userProfile,
      initialHistory: [],
      thinkingEnabled,
      verifiedNotesPath: markdownNotesPath || '',
      memories,
      skills: [],
    });
    const bootstrapPayload = buildVoiceBootstrapTurns({
      userProfile,
      recentMessages: messages,
      mode: voiceAssistantMode,
    });
    setBootstrapContextUsage(
      voiceBootstrapMetrics.totalTokens > 0 ? voiceBootstrapMetrics.totalTokens : bootstrapPayload.tokenCount
    );

    const prunedVoiceMessages = pruneHistoryByTokens(messages, VOICE_CONTEXT_BUDGET_GEMINI, voiceSystemInstruction);
    const usedVoiceTokens = Math.min(
      VOICE_CONTEXT_BUDGET_GEMINI,
      countTokens(voiceSystemInstruction)
        + messageTokenSum(prunedVoiceMessages)
        + (voiceBootstrapMetrics.memoryTokens || 0)
        + (voiceBootstrapMetrics.restoreTokens || 0)
    );
    setVoiceContextUsage(usedVoiceTokens);
  }, [
    messages,
    userProfile,
    thinkingEnabled,
    markdownNotesPath,
    memories,
    mainAssistantModelId,
    voiceAssistantMode,
    initialHistory,
    voiceBootstrapMetrics,
  ]);

  const maxTokenWindow = useMemo(() => {
    if (!mainAssistantModelId) return 100000;
    const model = getModelById(mainAssistantModelId);
    return model?.contextWindow || 100000;
  }, [mainAssistantModelId]);
  
  // Use ref to always get latest values (avoid closure issues)
  const attachedFilesRef = useRef(attachedFiles);
  const initialHistoryRef = useRef(initialHistory);
  const memoriesRef = useRef(memories);
  const messagesRef = useRef(messages);
  const mainAssistantModelRef = useRef(mainAssistantModelId);
  // Update refs whenever props change
  useEffect(() => {
    attachedFilesRef.current = attachedFiles;
    initialHistoryRef.current = initialHistory;
    memoriesRef.current = memories;
    messagesRef.current = messages; // Sync messages to ref
    mainAssistantModelRef.current = mainAssistantModelId;
    voiceAssistantModeRef.current = voiceAssistantMode;
  }, [attachedFiles, initialHistory, messages, mainAssistantModelId, memories, voiceAssistantMode]);

  useEffect(() => {
    voiceAssistantModeRef.current = voiceAssistantMode;
  }, [voiceAssistantMode]);

  useEffect(() => {
    voiceSessionBootstrapStateRef.current = voiceSessionBootstrapState;
  }, [voiceSessionBootstrapState]);

  // INITIAL HISTORY LOADER (Fix for delayed history loading)
  useEffect(() => {
    // If we have initial history but local messages are empty (or default), load it
    if (initialHistory && initialHistory.length > 0 && messages.length === 0) {
        console.log('[CORTEXA-MEMORY] Loading persisted history:', initialHistory.length, 'items');
        setMessages(initialHistory);
    }
  }, [initialHistory]); // Only run when initialHistory prop updates

  // HISTORY PERSISTENCE (Safe & Rolling Window)
  const hasLoadedInitialHistory = useRef(false);

  useEffect(() => {
    if (initialHistory && initialHistory.length > 0) {
        hasLoadedInitialHistory.current = true;
    }
  }, [initialHistory]);

  useEffect(() => {
    if (!ENABLE_LEGACY_HISTORY_SYNC) return;
    if (messages.length > 0) {
        // Find the last message
        const lastMsg = messages[messages.length - 1];

        // 1. If it's a user message, save immediately
        // 2. If it's an assistant message, save only when streaming is done
        // 3. System messages (like WhatsApp transit) are also saved immediately
        
        const shouldSave = 
            lastMsg.role === 'user' || 
            (lastMsg.role === 'assistant' && !lastMsg.isStreaming);

        if (shouldSave) {
            const historyToSave = messages.slice(-40); 
            electronAPI.invoke('save-history', historyToSave);
        }
    }
  }, [messages]);

  // Watch for Chatbot Completion — Smart Delegation Feedback Loop
  // OpenClaw: Uses stored summary from delegationResultRef (NOT shared messages)
  useEffect(() => {
      // Only trigger when delegation streaming STOPS and we have an active delegation
      if (false && !isStreamingOpenRouter && delegationActiveRef.current) {
          if (sessionRef.current) {
            // Use the stored delegation summary (max 200 chars, voice-friendly)
            const resultSummary = delegationResultRef.current || "The task was completed.";
            const isError = resultSummary.startsWith('Task failed:');

            const statusPrefix = isError
              ? "Task encountered an issue."
              : "Task completed successfully.";

            const feedbackMessage = `[DELEGATION_COMPLETE] ${statusPrefix}\n\nResult: "${resultSummary}"\n\nBriefly inform the user about the outcome. One or two sentences max. Do not repeat the full result.${isError ? ' Ask the user if they want to retry.' : ''}`;

            // Send LEAN feedback to voice AI session (no raw data, no traces)
            sendVoiceClientContent({
              turns: [{
                role: 'user',
                parts: [{ text: feedbackMessage }]
              }],
              turnComplete: true
            }, { usageType: 'non_billable_system' });

            // Hidden system message in local history for context continuity
            setMessages(prev => [...prev, {
              id: `${Date.now()}-delegation-complete`,
              role: 'user',
              text: feedbackMessage,
              timestamp: Date.now(),
              source: 'voice',
              isHidden: true
            }]);

            addLog('success', `Delegation complete. ${statusPrefix}`);
          }

          delegationActiveRef.current = false;
          delegationResultRef.current = null;
      }
  }, [isStreamingOpenRouter]);

  const setThinkingEnabled = useCallback((enabled: boolean) => {
    setThinkingEnabledState(enabled);
    thinkingEnabledRef.current = enabled;
  }, []);

  // Sync with storage on mount
  useEffect(() => {
    electronAPI.invoke('get-thinking-enabled').then((enabled: boolean) => {
        if (enabled !== undefined) setThinkingEnabled(enabled);
    });
  }, [setThinkingEnabled]);

  const addLog = useCallback((type: SystemLog['type'], message: string, details?: any) => {
    const newLog: SystemLog = {
      id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      timestamp: Date.now(),
      type,
      message,
      details
    };
    setLogs(prev => [...prev.slice(-99), newLog]); // Keep last 100 logs

    // EXTREME LOGGING FOR DEBUGGING
    const timestamp = new Date().toLocaleTimeString();
    const prefix = `[CORTEXA-DEBUG ${timestamp}]`;
    if (type === 'error') console.error(`${prefix} ❌ ${message}`, details || '');
    else if (type === 'warning') console.warn(`${prefix} ⚠️ ${message}`, details || '');
    else if (type === 'tool') console.log(`%c${prefix} 🛠️ ${message}`, 'color: #00e5ff; font-weight: bold; border-left: 3px solid #00e5ff; padding-left: 5px;', details || '');
    else if (type === 'success') console.log(`%c${prefix} ✅ ${message}`, 'color: #00ff8f; font-weight: bold;', details || '');
    else console.log(`${prefix} ℹ️ ${message}`, details || '');
  }, []);


  // Refs for audio processing
  const audioContextInputRef = useRef<AudioContext | null>(null);
  const audioContextOutputRef = useRef<AudioContext | null>(null);
  const outputAnalyserRef = useRef<AnalyserNode | null>(null);
  const inputAnalyserRef = useRef<AnalyserNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const sessionRef = useRef<any>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const latestVisualFrameRef = useRef<string | null>(null);
  const latestVisualFrameTimestampRef = useRef(0);
  const hasLoggedVisualFrameSendRef = useRef(false);

  const stopPlayback = useCallback(() => {
    sourcesRef.current.forEach(source => {
      try { source.stop(); } catch (e) { }
    });
    sourcesRef.current.clear();
    nextStartTimeRef.current = 0;
    onSpeakingChanged?.(false);
  }, [onSpeakingChanged]);

  const appendAssistantOutput = useCallback((delta: string) => {
    if (!delta) return;

    if (!currentAssistantMsgIdRef.current) {
      currentAssistantMsgIdRef.current = `live-a-${Date.now()}`;
    }

    setCurrentOutput(prev => {
      const newOutput = prev + delta;
      setMessages(msgs => {
        const existingIdx = msgs.findIndex(m => m.id === currentAssistantMsgIdRef.current);
        if (existingIdx !== -1) {
          const updated = [...msgs];
          updated[existingIdx] = { ...updated[existingIdx], text: newOutput, isStreaming: true, source: 'voice' };
          return updated;
        }

        return [...msgs, {
          id: currentAssistantMsgIdRef.current!,
          role: 'assistant',
          text: newOutput,
          timestamp: Date.now(),
          isStreaming: true,
          source: 'voice'
        }];
      });
      return newOutput;
    });
  }, []);

  const finalizeStreamingAssistantMessage = useCallback(() => {
    const finalThought = currentThought;
    const msgId = currentAssistantMsgIdRef.current;
    currentAssistantMsgIdRef.current = null;
    currentTurnHasThinkingRef.current = false;
    setIsThinking(false);

    if (!msgId) return;

    setMessages(msgs => {
      const existingIdx = msgs.findIndex(m => m.id === msgId);
      if (existingIdx === -1) return msgs;
      const updated = [...msgs];
      const existingMsg = updated[existingIdx];
      updated[existingIdx] = {
        ...existingMsg,
        isStreaming: false,
        thought: finalThought || existingMsg.thought
      };
      return updated;
    });

    setCurrentOutput('');
    setCurrentThought('');
  }, [currentThought]);

  const finalizeTranscribedUserInput = useCallback((text: string) => {
    const cleanVal = (text || '').trim();
    if (!cleanVal) return;

    setMessages(msgs => {
      const exists = msgs.some(m => m.role === 'user' && m.text.trim() === cleanVal && (Date.now() - m.timestamp < 5000));
      if (exists) return msgs;

      return [...msgs, {
        id: `${Date.now()}-u`,
        role: 'user',
        text: cleanVal,
        timestamp: Date.now(),
        source: 'voice'
      }];
    });
  }, []);

  const playAudioChunk = useCallback(async (base64Audio: string, sampleRate: number) => {
    if (!base64Audio || !audioContextOutputRef.current) return;

    setIsThinking(false);
    onSpeakingChanged?.(true);
    const ctx = audioContextOutputRef.current;
    if (ctx.state === 'suspended') await ctx.resume();

    nextStartTimeRef.current = Math.max(nextStartTimeRef.current, ctx.currentTime);

    try {
      const audioBuffer = await decodeAudioData(decode(base64Audio), ctx, sampleRate, 1);
      const source = ctx.createBufferSource();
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
      console.error('Error playing audio chunk:', err);
    }
  }, [onSpeakingChanged]);

  const sendVoiceClientContent = useCallback((payload: any, options: SendVoiceContentOptions = {}) => {
    const usageType: VoiceTurnUsageType =
      options.usageType || (options.createResponse === false ? 'non_billable_system' : 'billable_user');

    if (usageType === 'billable_user' && voiceCostLimitReachedRef.current) {
      setError('Voice AI limit reached');
      addLog('warning', 'Blocked billable voice turn because the managed budget is exhausted.');
      return;
    }

    if (usageType === 'billable_user') {
      const requestId =
        options.requestId ||
        `voice-${Date.now()}-${++voiceRequestSeqRef.current}-${Math.random().toString(36).slice(2, 7)}`;
      pendingBillableVoiceRequestIdRef.current = requestId;
      currentToolCallsInTurnRef.current = 0;
      currentDelegationsInTurnRef.current = 0;
      addLog('info', `[UsageTracker] Armed billable voice request: ${requestId}`);
    }

    const activeSession = sessionRef.current;
    if (!activeSession) return;
    if (!liveSessionReadyRef.current) {
      pendingLiveClientContentQueueRef.current.push({ payload, options });
      addLog('info', 'Live session setup abhi complete nahi hui. Client content queue mein hold kiya gaya hai.');
      return;
    }

    const turns = Array.isArray(payload?.turns) ? payload.turns : [];
    // [STABILITY_PATCH] Removed deprecated Realtime media interception logic
    activeSession.sendClientContent(payload);
  }, [addLog]);

  const deliverDelegationCompletionToParent = useCallback((
    run: ActiveBackgroundRun,
    eventType: TerminalDelegationEventType
  ) => {
    if (notifiedTerminalRunIdsRef.current.has(run.runId)) {
      pendingDelegationCompletionsRef.current.delete(run.runId);
      return true;
    }

    if (voiceAssistantModeRef.current !== 'unified') {
      return false;
    }

    if (!sessionRef.current || status !== ConnectionStatus.CONNECTED) {
      return false;
    }

    const feedbackMessage = buildDelegationFeedbackMessage(run, eventType);
    const isFailure = eventType === 'agent_run_failed';
    const isCancelled = eventType === 'agent_run_cancelled';

    try {
      sendVoiceClientContent({
        turns: [{
          role: 'user',
          parts: [{ text: feedbackMessage }]
        }],
        turnComplete: true
      }, { usageType: 'non_billable_system' });

      setMessages(prev => [...prev, {
        id: `${Date.now()}-${run.runId}-delegation-complete`,
        role: 'user',
        text: feedbackMessage,
        timestamp: Date.now(),
        source: 'voice',
        isHidden: true
      }]);

      notifiedTerminalRunIdsRef.current.add(run.runId);
      pendingDelegationCompletionsRef.current.delete(run.runId);

      if (isFailure || isCancelled) {
        console.warn(`[CORTEXA-BACKGROUND] ${run.runId}: delegated completion delivered with status ${eventType}.`);
      } else {
        console.log(`[CORTEXA-BACKGROUND] ${run.runId}: delegated completion delivered to parent.`);
      }

      return true;
    } catch (error) {
      addLog('warning', `[Delegation] Completion handoff for ${run.runId} could not be delivered. It will retry after reconnect.`, error);
      return false;
    }
  }, [addLog, sendVoiceClientContent, status]);

  useEffect(() => {
    setIsStreamingOpenRouter(activeBackgroundRuns.length > 0);
  }, [activeBackgroundRuns.length]);

  useEffect(() => {
    const unsubscribe = subscribeToAgentRuns((event) => {
      if (voiceAssistantModeRef.current !== 'unified') return;
      const run = event.run;
      if (!run || run.source !== 'voice_delegation') return;
      if (
        event.type !== 'agent_run_completed' &&
        event.type !== 'agent_run_failed' &&
        event.type !== 'agent_run_cancelled'
      ) {
        return;
      }
      if (notifiedTerminalRunIdsRef.current.has(run.runId)) return;

      const completionEvent: PendingDelegationCompletion = {
        run,
        eventType: event.type,
      };

      if (!deliverDelegationCompletionToParent(run, event.type)) {
        pendingDelegationCompletionsRef.current.set(run.runId, completionEvent);
      }
    });

    return unsubscribe;
  }, [deliverDelegationCompletionToParent]);

  useEffect(() => {
    if (voiceAssistantMode !== 'unified') return;
    if (status !== ConnectionStatus.CONNECTED || !sessionRef.current) return;
    if (pendingDelegationCompletionsRef.current.size === 0) return;

    Array.from(pendingDelegationCompletionsRef.current.values()).forEach(({ run, eventType }) => {
      if (notifiedTerminalRunIdsRef.current.has(run.runId)) {
        pendingDelegationCompletionsRef.current.delete(run.runId);
        return;
      }

      deliverDelegationCompletionToParent(run, eventType);
    });
  }, [deliverDelegationCompletionToParent, status, voiceAssistantMode]);

  const cleanup = useCallback(() => {
    console.log('Cleaning up session and audio...');
    // Final flush for managed tokens
    if (isManagedTokenRef.current && unsyncedVoiceRequestIdsRef.current.size > 0) {
       const pendingIds = Array.from(unsyncedVoiceRequestIdsRef.current);
       syncVoiceUsage(pendingIds);
       unsyncedVoiceRequestIdsRef.current.clear();
       unsyncedVoiceRequestsRef.current = 0;
       isManagedTokenRef.current = false;
    }
    pendingBillableVoiceRequestIdRef.current = null;
    countedVoiceRequestIdsRef.current.clear();
    managedCostRemainingUsdRef.current = null;
    estimatedSessionCostUsdRef.current = 0;
    voiceCostLimitReachedRef.current = false;
    liveSessionReadyRef.current = false;
    pendingLiveClientContentQueueRef.current = [];

    // Clear any pending reconnections
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }

    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach(track => track.stop());
    }
    if (audioContextInputRef.current && audioContextInputRef.current.state !== 'closed') {
      audioContextInputRef.current.close();
    }
    if (audioContextOutputRef.current && audioContextOutputRef.current.state !== 'closed') {
      audioContextOutputRef.current.close();
    }
    if (sessionRef.current) {
      const activeSession = sessionRef.current;
      sessionRef.current = null;
      try {
        (activeSession as any)._onmessage = undefined;
        (activeSession as any)._onerror = undefined;
        (activeSession as any)._onclose = undefined;
        activeSession.close();
      } catch (e) {
        console.warn('Error closing session:', e);
      }
    }

    micStreamRef.current = null;
    audioContextInputRef.current = null;
    audioContextOutputRef.current = null;
    inputAnalyserRef.current = null;
    outputAnalyserRef.current = null;
    stopPlayback();
    setStatus(ConnectionStatus.DISCONNECTED);
    isConnectingRef.current = false; // Release lock on cleanup
    onSpeakingChanged?.(false);
    latestVisualFrameRef.current = null;
    hasLoggedVisualFrameSendRef.current = false;
    setCurrentInput('');
    setCurrentOutput('');
    setCurrentThought('');
  }, [onSpeakingChanged, stopPlayback, syncVoiceUsage]);
  cleanupRef.current = cleanup;

  const disconnect = useCallback(() => {
    console.log('Manual disconnect requested');
    isManualDisconnectRef.current = true;
    reconnectAttemptsRef.current = 0;
    shouldSendContinueRef.current = false;
    pendingRecoveryMessageRef.current = null; // Clear on manual disconnect
    sessionResumptionHandleRef.current = null;
    cleanup();
  }, [cleanup]);

  useEffect(() => {
    const previous = lastAppliedThinkingEnabledRef.current;
    lastAppliedThinkingEnabledRef.current = thinkingEnabled;

    if (previous === null || previous === thinkingEnabled) {
      return;
    }

    if (status !== ConnectionStatus.CONNECTED) {
      return;
    }

    addLog('info', `Thinking mode ${thinkingEnabled ? 'enabled' : 'disabled'}. Refreshing voice session...`);
    isManualDisconnectRef.current = false;
    cleanup();
    setTimeout(() => {
      void connectRef.current();
    }, 250);
  }, [thinkingEnabled, status, addLog, cleanup]);

  // Mode switching removed — unified mode only. Kept ref for API compatibility.
  const lastAppliedVoiceAssistantModeRef = useRef<VoiceAssistantMode | null>(null);
  useEffect(() => {
    lastAppliedVoiceAssistantModeRef.current = voiceAssistantMode;
  }, [voiceAssistantMode]);

  const sendOpenRouterChat = useCallback(async (text: string, modelId: string, attachments: { name: string, data: string, mimeType: string, path?: string }[] = []) => {
      if (!onDelegateTask) {
          addLog('error', 'Delegation failed: onDelegateTask is not connected.');
          return null;
      }

      const runId = activeDelegationRunRef.current + 1;
      activeDelegationRunRef.current = runId;

      try {
        delegationActiveRef.current = true;
        delegationResultRef.current = null;
        addLog('info', 'Routing delegated task to isolated Worker session...');

        let delegationPrompt = text;
        if (attachments.length > 0) {
            delegationPrompt += '\n\n[System Note: User has conceptually attached ' + attachments.length + ' files. Reference context if needed]';
        }

        const result = await onDelegateTask(delegationPrompt, { source: 'voice_delegation' });
        if (runId === activeDelegationRunRef.current && result && typeof result === 'object' && 'accepted' in result && result.accepted) {
          addLog('success', `Delegated task started in background (${result.runId}).`);
        }

        return result;
      } catch (err: any) {
        if (err.name === 'AbortError') return null;
        console.error('Delegation routing Error:', err);
        addLog('error', 'Delegation routing failed: ' + err.message);
        return null;
      }
  }, [onDelegateTask, addLog]);
  sendOpenRouterChatRef.current = sendOpenRouterChat;

  const connect = async () => {
    // --- SECURITY GUARD ---
    const access = await checkAccess('voice');
    if (!access.isAllowed) {
        if (access.reason === 'limit_reached') {
            setError('limit_reached');
        } else if (access.reason === 'blocked' || access.reason === 'pending') {
            setError('Account Restricted.');
        } else {
            setError('Subscription Expired. Please Renew.');
        }
        return;
    }

    // Session Lock: Prevent multiple concurrent connection attempts
    if (isConnectingRef.current) {
        console.warn('[CORTEXA-SESSION] Connection attempt already in progress. Ignoring.');
        return;
    }

    // Already Connected: Don't start another one
    if (sessionRef.current && status === ConnectionStatus.CONNECTED) {
        console.warn('[CORTEXA-SESSION] Already connected. Use disconnect() first.');
        return;
    }

    const sessionID = ++currentSessionIDRef.current;
    isConnectingRef.current = true;

    try {
      isManualDisconnectRef.current = false;
      setStatus(ConnectionStatus.CONNECTING);
      setError(null);
      setLastConnectionError(null);

      const ctx = {
        // State setters
        setError, setStatus, setMessages, setCurrentInput, setCurrentOutput,
        setCurrentThought, setIsThinking, setIsMicMuted, setVoiceRequestsRemaining,
        // Refs
        sessionRef, audioContextInputRef, audioContextOutputRef,
        outputAnalyserRef, inputAnalyserRef, nextStartTimeRef, sourcesRef, micStreamRef,
        isConnectingRef, currentSessionIDRef, reconnectAttemptsRef,
        isManagedTokenRef, managedCostRemainingUsdRef, estimatedSessionCostUsdRef, voiceCostLimitReachedRef,
        sessionVoiceRequestsCountRef, unsyncedVoiceRequestsRef,
        pendingBillableVoiceRequestIdRef, countedVoiceRequestIdsRef, unsyncedVoiceRequestIdsRef,
        thinkingEnabledRef, currentAssistantMsgIdRef, currentTurnHasThinkingRef,
        delegationActiveRef, shouldSendContinueRef, pendingRecoveryMessageRef,
        isManualDisconnectRef, initialHistoryRef, messagesRef, memoriesRef, attachedFilesRef,
        mainAssistantModelRef, voiceAssistantModeRef, currentToolCallsInTurnRef, currentDelegationsInTurnRef,
        liveSessionReadyRef, liveSetupFallbackAttemptedRef, pendingLiveClientContentQueueRef,
        voiceSessionBootstrapStateRef, sessionResumptionHandleRef, selectedMicIdRef,
        // Callbacks
        addLog, cleanup, connect, setVoiceSessionBootstrapState, setVoiceBootstrapMetrics,
        sendVoiceClientContent, handleAutoReconnect, sendOpenRouterChat, stopOpenRouterChat: stopOpenRouterChat || (() => {}), syncVoiceUsage,
        // Props
        userProfile, voiceRequestsRemaining, voiceAssistantMode,
        onSpeakingChanged, onVisualizingChanged, onImageGenerated, onDiagramGenerated,
        onMemoriesUpdated, onDashboardUpdated, onNotesUpdated, onTasksUpdated, onYouTubePlay,
        onMicStatusChange: (nextStatus: 'ready' | 'missing' | 'denied', msg?: string) => {
          setMicStatus(nextStatus);
          setMicNotice(msg || null);
        },
        onClassifiedError: (classified: ClassifiedLiveError) => {
          setLastConnectionError(classified);
        },
        // Other
        electronAPI, status,
      };

      await connectGemini(ctx, sessionID);
    } catch (err: any) {
      isConnectingRef.current = false;
      const classified = classifyLiveError(err);
      const safeMsg = redactSensitiveKeys(err?.message || classified.userMessage);
      console.error('Connection failed during setup:', safeMsg);
      addLog('error', `Voice setup failed (${classified.category}): ${classified.userMessage}`, {
        detail: safeMsg,
      });
      setLastConnectionError(classified);
      setError(classified.userMessage);
      setStatus(classified.permanent ? ConnectionStatus.DISCONNECTED : ConnectionStatus.ERROR);
      cleanup();
      if (!classified.permanent) {
        handleAutoReconnect({ ...err, message: safeMsg, classified });
      }
    }
  };

  connectRef.current = connect;

  const handleAutoReconnect = useCallback((reason?: any) => {
    const classified: ClassifiedLiveError = reason?.classified || classifyLiveError(reason, reason?.code);
    const errorMsg = redactSensitiveKeys(reason?.message || reason?.reason || classified.rawMessage || '');

    console.warn(`[CORTEXA-VOICE] handleAutoReconnect | category=${classified.category} | permanent=${classified.permanent} | attempts=${reconnectAttemptsRef.current}/3 | manualDisconnect=${isManualDisconnectRef.current}`);

    // Permanent errors — never retry
    if (classified.permanent) {
      console.error('[CORTEXA-VOICE] PERMANENT ERROR — no retry:', classified.userMessage);
      addLog('error', `${classified.userMessage} ${classified.actionHint}`);
      isManualDisconnectRef.current = true;
      setLastConnectionError(classified);
      setError(classified.userMessage);
      setStatus(ConnectionStatus.DISCONNECTED);
      return;
    }

    // Manual disconnect — always stop, no reconnect
    if (isManualDisconnectRef.current) {
      console.log('[CORTEXA-VOICE] Manual disconnect detected — session stays closed.');
      return;
    }

    // Auto-reconnect with exponential backoff: max 3 attempts per user session
    if (reconnectAttemptsRef.current < 3) {
      reconnectAttemptsRef.current += 1;
      const delayMs = getExponentialBackoffMs(reconnectAttemptsRef.current);
      shouldSendContinueRef.current = true;
      addLog('info', `Connection interrupted (${classified.userMessage}). Retrying in ${(delayMs / 1000).toFixed(1)}s (${reconnectAttemptsRef.current}/3)...`);
      setTimeout(() => {
        if (!isManualDisconnectRef.current) {
          connectRef.current?.();
        }
      }, delayMs);
    } else {
      console.warn('[CORTEXA-VOICE] Max reconnects (3/3) reached. Manual restart required.');
      setLastConnectionError(classified);
      addLog('warning', `Auto-reconnect stopped after 3/3 attempts (${classified.userMessage}). Click Retry or open Settings.`);
      isManualDisconnectRef.current = true;
      setStatus(ConnectionStatus.ERROR);
    }
  }, [addLog]);

  const retryConnect = useCallback(() => {
    reconnectAttemptsRef.current = 0;
    isManualDisconnectRef.current = false;
    setLastConnectionError(null);
    setError(null);
    void connectRef.current?.();
  }, []);

  useEffect(() => {
    return cleanup;
  }, [cleanup]);

  const sendVideoFrame = useCallback((base64Data: string) => {
    latestVisualFrameRef.current = base64Data;
    latestVisualFrameTimestampRef.current = Date.now();

    if (sessionRef.current && status === ConnectionStatus.CONNECTED) {
      try {
        // Use dedicated 'video' key (not legacy 'media') for proper video frame routing.
        // For proxy mode mockSession, 'video' is passed through to Vertex AI's realtimeInput.video field.
        // For direct SDK mode, the SDK converts 'video' → tImageBlob → wire format correctly.
        const payload = {
          video: {
            data: base64Data,
            mimeType: 'image/jpeg'
          }
        };
        sessionRef.current.sendRealtimeInput(payload);
        if (!hasLoggedVisualFrameSendRef.current) {
          hasLoggedVisualFrameSendRef.current = true;
          addLog('info', `Visual input active: first JPEG frame sent (${base64Data.length} base64 chars).`);
        }
      } catch (err) {
        console.error('Error sending video frame:', err);
      }
    }
  }, [addLog, status]);

  const sendTextMessage = useCallback((
    text: string,
    silent: boolean = false,
    source: 'voice' | 'chat' = 'voice'
  ) => {
    if (sessionRef.current && status === ConnectionStatus.CONNECTED) {
      try {
        if (!silent && voiceCostLimitReachedRef.current) {
          setError('Voice AI limit reached');
          return;
        }

        if (!silent) {
          const requestId = `voice-${Date.now()}-${++voiceRequestSeqRef.current}-${Math.random().toString(36).slice(2, 7)}`;
          pendingBillableVoiceRequestIdRef.current = requestId;
          currentToolCallsInTurnRef.current = 0;
          currentDelegationsInTurnRef.current = 0;
          addLog('info', `[UsageTracker] Armed billable voice request: ${requestId}`);
        }

        sessionRef.current.sendRealtimeInput({ text });

        if (!silent) {
          setMessages(prev => [...prev, {
            id: `${Date.now()}-u`,
            role: 'user',
            text,
            timestamp: Date.now(),
            source
          }]);
          addLog('info', `${source === 'chat' ? 'Typed chat' : 'User'} sent message: ${text.substring(0, 30)}${text.length > 30 ? '...' : ''}`);
        } else {
          addLog('info', `Sent background system command`);
        }
      } catch (err) {
        console.error('Error sending text message:', err);
      }
    }
  }, [status, addLog]);

  const sendMultimodalMessage = useCallback((
    text: string,
    attachments: { name: string, data: string, mimeType: string }[],
    source: 'voice' | 'chat' = 'voice'
  ) => {
    if (sessionRef.current && status === ConnectionStatus.CONNECTED) {
      try {
        if (voiceCostLimitReachedRef.current) {
          setError('Voice AI limit reached');
          return;
        }

        const fileNames = attachments.map(f => f.name).join(', ');
        addLog('info', `Sending ${attachments.length} files to Cortexa: ${fileNames}`);

        // Build parts array: FILES FIRST, then TEXT PROMPT
        // This ensures AI sees the file data before the question (proper context)
        const parts: any[] = [];

        // Add all file attachments as inlineData parts
        attachments.forEach(file => {
          const rawData = file.data.includes(',') ? file.data.split(',')[1] : file.data;
          parts.push({
            inlineData: {
              mimeType: file.mimeType,
              data: rawData
            }
          });
          addLog('tool', `📎 Prepared ${file.name} (${file.mimeType})`, { 
            sizeKB: `${Math.round(rawData.length / 1024)} KB` 
          });
        });

        // Add text prompt AFTER files (so AI analyzes files in context of the prompt)
        const finalPrompt = text && text.trim() 
          ? text 
          : `I've attached ${attachments.length} file(s) (${fileNames}). Please analyze them carefully and tell me what you find. Be specific and accurate.`;
        
        parts.push({
          text: finalPrompt
        });

        // Send as a SINGLE turn with all parts together
        sendVoiceClientContent({
          turns: [{
            role: 'user',
            parts: parts
          }],
          turnComplete: true
        }, { usageType: 'billable_user' });

        // UI Update
        const displayText = text || `[Attached ${attachments.length} files: ${fileNames}]`;
        setMessages(prev => [...prev, {
          id: `${Date.now()}-u`,
          role: 'user',
          text: displayText,
          timestamp: Date.now(),
          source
        }]);

        addLog('success', `✓ Multimodal message sent: ${attachments.length} files + prompt`);
      } catch (err: any) {
        console.error('Multimodal transmission failed:', err);
        addLog('error', `Transmission Error: ${err.message}`);
      }
    } else {
      addLog('warning', 'Connection unavailable. Establish session before sending files.');
    }
  }, [status, addLog, sendVoiceClientContent]);

  // Track which files have already been pushed to the context to avoid duplicates
  const prevAttachedFilesRef = useRef<Set<string>>(new Set());

  // [STABILITY_PATCH] Auto-sync disabled to prevent disconnections and ensure manual control.

  return {
    connect,
    disconnect,
    status,
    messages,
    setMessages,
    currentInput,
    currentOutput,
    error,
    setError,
    analyser: outputAnalyserRef.current,
    micAnalyser: inputAnalyserRef.current,
    sendVideoFrame,
    sendTextMessage,
    sendMultimodalMessage,
    currentThought,
    isThinking,
    isStreamingOpenRouter,
    thinkingEnabled,
    setThinkingEnabled,
    addLog,
    logs,
    stopOpenRouterChat: useCallback((runId?: string) => {
      try {
        stopOpenRouterChat?.(runId);
      } catch (e) {
        console.warn('Failed to stop delegated chatbot task:', e);
      }
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      setIsThinking(false);
      setCurrentThought('');
      addLog('warning', `Background AI task stop requested${runId ? ` (${runId})` : ''}`);
    }, [addLog, stopOpenRouterChat]),

    currentTokenUsage,
    maxTokenWindow,
    chatContextUsage,
    chatContextLimit,
    bootstrapContextUsage,
    bootstrapContextLimit,
    voiceContextUsage,
    voiceContextLimit,
    voiceBootstrapMetrics,
    voiceSessionBootstrapState,
    liveCompressionTriggerTokens: Number(GEMINI_COMPRESSION_TRIGGER_TOKENS),
    liveCompressionTargetTokens: Number(GEMINI_COMPRESSION_TARGET_TOKENS),

    sendOpenRouterChat,
    lastConnectionError,
    micStatus,
    micNotice,
    audioInputDevices,
    selectedMicId,
    setSelectedMicId,
    refreshAudioDevices,
    retryConnect,
    isMicMuted,
    toggleMic: useCallback(() => {
        if (micStreamRef.current) {
            const audioTracks = micStreamRef.current.getAudioTracks();
            if (audioTracks.length > 0) {
                // Toggle based on current state of first track
                const isCurrentlyEnabled = audioTracks[0].enabled;
                const newEnabledState = !isCurrentlyEnabled;
                
                audioTracks.forEach(track => {
                    track.enabled = newEnabledState;
                });
                
                setIsMicMuted(!newEnabledState);
                addLog('info', newEnabledState ? 'Microphone Unmuted' : 'Microphone Muted');
            } else {
                addLog('warning', 'No audio tracks found to mute/unmute');
            }
        } else {
            addLog('warning', 'Microphone stream not active');
        }
    }, [addLog])
  };
};
