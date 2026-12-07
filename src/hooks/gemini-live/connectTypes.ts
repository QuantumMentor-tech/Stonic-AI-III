// ── Connect Context Types ─────────────────────────────────────────────────────
// Shared interface passed to connectGemini().
// All refs, state setters, and callbacks the connect function needs.

import React from 'react';
import { ConnectionStatus, Message } from '../../types';
import { SystemLog, VoiceSessionBootstrapState } from '../../types/gemini-live';
import { VoiceAssistantMode } from '../../config/voice-assistant-mode';
import { ClassifiedLiveError } from '../../lib/live-error-classifier';

export interface ConnectContext {
    // ── State Setters ────────────────────────────────────────────────────────
    setError: React.Dispatch<React.SetStateAction<string | null>>;
    setStatus: React.Dispatch<React.SetStateAction<ConnectionStatus>>;
    setMessages: React.Dispatch<React.SetStateAction<Message[]>>;
    setCurrentInput: React.Dispatch<React.SetStateAction<string>>;
    setCurrentOutput: React.Dispatch<React.SetStateAction<string>>;
    setCurrentThought: React.Dispatch<React.SetStateAction<string>>;
    setIsThinking: React.Dispatch<React.SetStateAction<boolean>>;
    setIsMicMuted: React.Dispatch<React.SetStateAction<boolean>>;
    setVoiceRequestsRemaining: React.Dispatch<React.SetStateAction<number | null>>;

    // ── Refs ─────────────────────────────────────────────────────────────────
    sessionRef: React.MutableRefObject<any>;
    audioContextInputRef: React.MutableRefObject<AudioContext | null>;
    audioContextOutputRef: React.MutableRefObject<AudioContext | null>;
    outputAnalyserRef: React.MutableRefObject<AnalyserNode | null>;
    inputAnalyserRef: React.MutableRefObject<AnalyserNode | null>;
    nextStartTimeRef: React.MutableRefObject<number>;
    sourcesRef: React.MutableRefObject<Set<AudioBufferSourceNode>>;
    micStreamRef: React.MutableRefObject<MediaStream | null>;
    isConnectingRef: React.MutableRefObject<boolean>;
    currentSessionIDRef: React.MutableRefObject<number>;
    reconnectAttemptsRef: React.MutableRefObject<number>;
    isManagedTokenRef: React.MutableRefObject<boolean>;
    managedCostRemainingUsdRef: React.MutableRefObject<number | null>;
    estimatedSessionCostUsdRef: React.MutableRefObject<number>;
    voiceCostLimitReachedRef: React.MutableRefObject<boolean>;
    sessionVoiceRequestsCountRef: React.MutableRefObject<number>;
    unsyncedVoiceRequestsRef: React.MutableRefObject<number>;
    pendingBillableVoiceRequestIdRef: React.MutableRefObject<string | null>;
    countedVoiceRequestIdsRef: React.MutableRefObject<Set<string>>;
    unsyncedVoiceRequestIdsRef: React.MutableRefObject<Set<string>>;
    thinkingEnabledRef: React.MutableRefObject<boolean>;
    currentAssistantMsgIdRef: React.MutableRefObject<string | null>;
    currentTurnHasThinkingRef: React.MutableRefObject<boolean>;
    delegationActiveRef: React.MutableRefObject<boolean>;
    shouldSendContinueRef: React.MutableRefObject<boolean>;
    pendingRecoveryMessageRef: React.MutableRefObject<string | null>;
    isManualDisconnectRef: React.MutableRefObject<boolean>;
    initialHistoryRef: React.MutableRefObject<Message[]>;
    messagesRef: React.MutableRefObject<Message[]>;
    memoriesRef: React.MutableRefObject<any[]>;
    attachedFilesRef: React.MutableRefObject<any[]>;
    mainAssistantModelRef: React.MutableRefObject<string | undefined>;
    voiceAssistantModeRef: React.MutableRefObject<VoiceAssistantMode>;
    currentToolCallsInTurnRef: React.MutableRefObject<number>;
    currentDelegationsInTurnRef: React.MutableRefObject<number>;
    liveSessionReadyRef: React.MutableRefObject<boolean>;
    liveSetupFallbackAttemptedRef: React.MutableRefObject<boolean>;
    pendingLiveClientContentQueueRef: React.MutableRefObject<Array<{ payload: any; options?: any }>>;
    voiceSessionBootstrapStateRef: React.MutableRefObject<VoiceSessionBootstrapState>;
    sessionResumptionHandleRef: React.MutableRefObject<string | null>;
    selectedMicIdRef?: React.MutableRefObject<string>;

    // ── Callbacks ────────────────────────────────────────────────────────────
    addLog: (type: SystemLog['type'], message: string, details?: any) => void;
    cleanup: () => void;
    connect: () => void;
    setVoiceSessionBootstrapState: React.Dispatch<React.SetStateAction<VoiceSessionBootstrapState>>;
    setVoiceBootstrapMetrics: React.Dispatch<React.SetStateAction<{
        totalTokens: number;
        memoryTokens: number;
        restoreTokens: number;
        replayTokens: number;
        replayTurns: number;
    }>>;
    sendVoiceClientContent: (payload: any, options?: any) => void;
    handleAutoReconnect: (reason?: any) => void;
    sendOpenRouterChat: (text: string, modelId: string, attachments?: any[]) => Promise<any>;
    stopOpenRouterChat: (runId?: string) => void;
    syncVoiceUsage: (count: number | string[]) => Promise<number | false>;

    // ── Props ────────────────────────────────────────────────────────────────
    userProfile: any;
    voiceRequestsRemaining: number | null;
    voiceAssistantMode: VoiceAssistantMode;
    onSpeakingChanged?: (speaking: boolean) => void;
    onVisualizingChanged?: (...args: any[]) => void;
    onImageGenerated?: (url: string) => void;
    onDiagramGenerated?: (html: string) => void;
    onMemoriesUpdated?: (memories: any[]) => void;
    onDashboardUpdated?: (data: any) => void;
    onNotesUpdated?: (notes: any[]) => void;
    onTasksUpdated?: (tasks: any[]) => void;
    onYouTubePlay?: (videoId: string) => void;
    onMicStatusChange?: (status: 'ready' | 'missing' | 'denied', message?: string) => void;
    onClassifiedError?: (classified: ClassifiedLiveError) => void;

    // ── Other ────────────────────────────────────────────────────────────────
    electronAPI: any;
    status: ConnectionStatus;
}
