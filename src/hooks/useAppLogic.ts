import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { useGeminiLive } from './useGeminiLive';
import { useTextAgent } from './useTextAgent';
import { useZoom } from './useZoom';
import { useAudio } from './useAudio';
import { ConnectionStatus, Chat, Message } from '../types';
import {
    ActiveBackgroundRun,
    requestActiveRunsSync,
    subscribeToAgentRuns,
} from '../lib/background-agent-gateway';
import {
    clearVoiceDelegationManager,
    configureVoiceDelegationManager,
    startVoiceDelegationTask,
    stopVoiceDelegationTask,
} from '../lib/voice-delegation-manager';

// Sub-hooks (modular)
import { useMemoryVault } from './app-logic/useMemoryVault';
import {
    useModelManager,
    MAIN_ASSISTANT_STORAGE_KEY,
    CHILD_AGENT_STORAGE_KEY,
} from './app-logic/useModelManager';
import {
    DEFAULT_VOICE_ASSISTANT_MODE,
    normalizeVoiceAssistantMode,
    VoiceAssistantMode,
} from '../config/voice-assistant-mode';
import {
    MAIN_ASSISTANT_MODEL_ID,
    MAIN_ASSISTANT_MODEL_NAME,
    CHILD_AGENT_MODEL_ID,
} from '../config/models-config';

// Safely access electronAPI from window
const electronAPI = (window as any).electronAPI;
const LEGACY_ACTIVE_CHAT_STORAGE_KEY = 'stonic_active_chat_id';
const ACTIVE_CHAT_STORAGE_KEY = 'cortexa_active_chat_id';

const createChatSession = (title: string = 'New Chat'): Chat => ({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
    title,
    messages: [],
    timestamp: Date.now(),
    model: MAIN_ASSISTANT_MODEL_NAME
});

export const useAppLogic = () => {
    useZoom(); // Initialize zoom shortcuts
    const { playClick } = useAudio();

    // ── Sub-hooks (Modular) ───────────────────────────────────────────────────
    const memoryVault = useMemoryVault();
    const modelManager = useModelManager();

    // Destructure for backward-compatible usage throughout this hook
    const {
        memories, setMemories, newMemoryInput, setNewMemoryInput,
        handleAddMemory, handleDeleteMemory, handleMemoriesUpdated,
        userProfile, setUserProfile, handleUpdateProfile,
        notes, setNotes, handleSaveNote, handleDeleteNote,
        tasks, setTasks, handleSaveTasks,
        dashboardSettings, setDashboardSettings, handleUpdateDashboardSettings,
        importedFolders, setImportedFolders, vaultPath, setVaultPath,
        markdownNotesPath,
        editingFolderIdx, setEditingFolderIdx, tempFolderName, setTempFolderName,
        handleImportFolder, handleOpenFolder, handleRemoveFolder,
        handleStartRename, handleFinishRename,
    } = memoryVault;

    const {
        mainAssistantModel,
        setMainAssistantModel,
        childAgentModel,
        setChildAgentModel,
        mainAssistantModelMeta,
        childAgentModelMeta,
        modelsNotice,
    } = modelManager;

    // ── Core UI State ─────────────────────────────────────────────────────────
    const [activeTab, setActiveTab] = useState('intelligence');
    const [inputMode, setInputMode] = useState('voice');
    const [isAISpeaking, setIsAISpeaking] = useState(false);
    const [generatedImage, setGeneratedImage] = useState<string | null>(null);
    const [generatedDiagram, setGeneratedDiagram] = useState<string | null>(null);
    const [isMemoryModalOpen, setIsMemoryModalOpen] = useState(false);
    const [isUserModalOpen, setIsUserModalOpen] = useState(false);
    const [isDashboardModalOpen, setIsDashboardModalOpen] = useState(false);
    const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
    const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
    const [settingsSection, setSettingsSection] = useState<'api' | 'microphone' | 'guide'>('api');
    const [micToast, setMicToast] = useState(false);
    const micToastTimerRef = useRef<number | null>(null);
    const [hasCheckedKey, setHasCheckedKey] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [isInitialLoading, setIsInitialLoading] = useState(true);
    const checkAccess = useCallback(async (_action?: string) => ({
        isAllowed: true as const,
        reason: undefined as undefined | 'blocked' | 'expired' | 'limit_reached' | 'pending'
    }), []);
    const [accountAccessState, setAccountAccessState] = useState<{ isAllowed: boolean; reason?: 'blocked' | 'expired' | 'limit_reached' | 'pending' } | null>(null);
    const [isVisualizing, setIsVisualizing] = useState(false);
    const [rightPanelMode, setRightPanelMode] = useState<'chat' | 'terminal' | 'workspace' | 'tasks'>('chat');
    const [centerView, setCenterView] = useState<'chat' | 'settings'>('chat');


    // Internal loading removed (Handled by native splash screen)
    const [isVisualHubExpanded, setIsVisualHubExpanded] = useState(false);

    // ── Chat Session State (not extracted — tightly coupled with Voice AI) ────
    const [chatInput, setChatInput] = useState('');
    const [chats, setChats] = useState<Chat[]>([]);
    const [activeChatId, setActiveChatId] = useState('');
    const [attachedFiles, setAttachedFiles] = useState<{ name: string, data: string, mimeType: string, path?: string }[]>([]);
    const [dashboardData, setDashboardData] = useState<any>(null);
    const [isDashboardLoading, setIsDashboardLoading] = useState(false);
    const [activeVideoId, setActiveVideoId] = useState<string | null>(null);
    const [voiceHistory, setVoiceHistory] = useState<any[]>([]);
    const [activeBackgroundRuns, setActiveBackgroundRuns] = useState<ActiveBackgroundRun[]>([]);
    const [voiceAssistantMode, setVoiceAssistantMode] = useState<VoiceAssistantMode>(DEFAULT_VOICE_ASSISTANT_MODE);
    const hasLoadedChatsRef = useRef(false);
    const chatSwitchInProgressRef = useRef(false);
    const chatsRef = useRef<Chat[]>([]);
    const pendingVoiceUiPayloadRef = useRef<null | {
        text: string;
        attachments: { name: string, data: string, mimeType: string, path?: string }[];
    }>(null);
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const memoryInputRef = useRef<HTMLInputElement>(null);



    // Load chat sessions on mount (memory/vault/notes/tasks loaded by useMemoryVault sub-hook)
    useEffect(() => {
        // Load Chats (session-based history)
        const legacyChatId = localStorage.getItem(LEGACY_ACTIVE_CHAT_STORAGE_KEY);
        if (legacyChatId && !localStorage.getItem(ACTIVE_CHAT_STORAGE_KEY)) {
            localStorage.setItem(ACTIVE_CHAT_STORAGE_KEY, legacyChatId);
        }

        electronAPI.invoke('load-chats').then((loadedChats: Chat[]) => {
            const safeChats = Array.isArray(loadedChats) ? loadedChats : [];
            const cleanedChats = safeChats.filter(c => 
                (c.messages && c.messages.length > 0) || (c.title !== 'New Chat' && c.title !== 'Untitled Session')
            );
            
            const freshChat = createChatSession('New Chat');
            const normalized = [freshChat, ...cleanedChats];

            const resolvedActiveId = freshChat.id;

            setChats(normalized);
            setActiveChatId(resolvedActiveId);
            localStorage.setItem(ACTIVE_CHAT_STORAGE_KEY, resolvedActiveId);
            setVoiceHistory([]);
            hasLoadedChatsRef.current = true;
        });

        // Gemini-only: just verify Gemini key exists
        electronAPI.invoke('get-gemini-token').then(() => {
            setHasCheckedKey(true);
        });
        electronAPI.invoke('get-voice-assistant-mode').then((mode: unknown) => {
            setVoiceAssistantMode(normalizeVoiceAssistantMode(mode));
        });

    }, []);

    useEffect(() => {
        const handleSettingsUpdated = () => {
            setMainAssistantModel(localStorage.getItem(MAIN_ASSISTANT_STORAGE_KEY) || MAIN_ASSISTANT_MODEL_ID);
            setChildAgentModel(localStorage.getItem(CHILD_AGENT_STORAGE_KEY) || CHILD_AGENT_MODEL_ID);
            electronAPI.invoke('get-voice-assistant-mode').then((mode: unknown) => {
                setVoiceAssistantMode(normalizeVoiceAssistantMode(mode));
            });
        };

        window.addEventListener('cortexa-settings-updated', handleSettingsUpdated);
        return () => window.removeEventListener('cortexa-settings-updated', handleSettingsUpdated);
    }, [setMainAssistantModel, setChildAgentModel]);

    const handleDeleteHistoryItem = async (timestamp: number) => {
        setMessages(prev => prev.filter(m => m.timestamp !== timestamp));
    };

    const handleClearHistory = async () => {
        setMessages([]);
        setVoiceHistory([]);
    };

    const handleImageGenerated = useCallback((url: string) => {
        setGeneratedImage(url);
        setIsVisualHubExpanded(true);
    }, []);

    const handleDiagramGenerated = useCallback((html: string) => {
        setGeneratedDiagram(html);
        setIsVisualHubExpanded(true);
    }, []);



    const handleDashboardUpdate = useCallback((data: any) => {
        setDashboardData(data);
        setIsDashboardLoading(false);
    }, []);
    const handleYouTubePlay = useCallback((videoId: string) => {
        electronAPI.invoke('play-youtube-video', videoId);
    }, []);

    const stopActiveBackgroundRun = useCallback((runId?: string) => {
        stopVoiceDelegationTask(runId);
    }, []);

    const activeChat = useMemo(
        () => chats.find(c => c.id === activeChatId) || null,
        [chats, activeChatId]
    );
    const activeChatMessages = useMemo<Message[]>(
        () => (activeChat?.messages || []) as Message[],
        [activeChat]
    );

    useEffect(() => {
        const unsubscribe = subscribeToAgentRuns((event) => {
            if (event.type === 'agent_runs_synced') {
                setActiveBackgroundRuns((event.runs || []).filter((run) => run.source === 'voice_delegation'));
                return;
            }

            const run = event.run;
            if (!run || run.source !== 'voice_delegation') return;

            setActiveBackgroundRuns((prev) => {
                if (event.type === 'agent_run_started' || event.type === 'agent_run_updated') {
                    const next = prev.filter((entry) => entry.runId !== run.runId);
                    next.push(run);
                    return next.sort((a, b) => a.startedAt - b.startedAt);
                }

                return prev.filter((entry) => entry.runId !== run.runId);
            });
        });

        requestActiveRunsSync();
        return unsubscribe;
    }, []);

    useEffect(() => {
        chatsRef.current = chats;
    }, [chats]);

    // Integrated Gemini Voice AI
    const {
        connect,
        disconnect,
        status,
        messages,
        analyser,
        micAnalyser,
        currentOutput,
        isThinking,
        currentThought,
        thinkingEnabled,
        setThinkingEnabled,
        addLog,
        logs,
        sendTextMessage,
        sendMultimodalMessage,
        sendVideoFrame,
        sendOpenRouterChat,
        isStreamingOpenRouter,
        stopOpenRouterChat,
        setMessages,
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
        liveCompressionTriggerTokens,
        liveCompressionTargetTokens,
        isMicMuted,
        toggleMic,
        lastConnectionError,
        micStatus,
        micNotice,
        audioInputDevices,
        selectedMicId,
        setSelectedMicId,
        refreshAudioDevices,
        retryConnect,
        error,
        setError
    } = useGeminiLive({
        onSpeakingChanged: setIsAISpeaking,
        userProfile,
        onVisualizingChanged: setIsVisualizing,
        onImageGenerated: handleImageGenerated,
        onDiagramGenerated: handleDiagramGenerated,
        onMemoriesUpdated: handleMemoriesUpdated,
        initialHistory: activeChatMessages,
        onDashboardUpdated: handleDashboardUpdate,
        onNotesUpdated: setNotes,
        onTasksUpdated: setTasks,
        onYouTubePlay: handleYouTubePlay,
        attachedFiles,
        mainAssistantModelId: mainAssistantModelMeta.id,
        markdownNotesPath,
        memories,
        activeBackgroundRuns,
        voiceAssistantMode,
        stopOpenRouterChat: stopActiveBackgroundRun,
        onDelegateTask: async (text: string, options?: { source?: 'voice_delegation' | 'direct_text' }) => {
            return startVoiceDelegationTask({
                taskDescription: text,
                source: options?.source || 'voice_delegation',
            });
        }
    });

    const textAgent = useTextAgent({
        userProfile,
        markdownNotesPath,
        memories,
        onImageGenerated: handleImageGenerated,
        onDiagramGenerated: handleDiagramGenerated,
        onDashboardUpdated: handleDashboardUpdate,
        onNotesUpdated: setNotes,
        onTasksUpdated: setTasks,
        onMemoriesUpdated: handleMemoriesUpdated,
        onYouTubePlay: handleYouTubePlay,
        thinkingEnabled,
        modelId: childAgentModelMeta.id,
        modelProvider: 'google',
        addLog,
        messages,
        setMessages,
    });

    const lastLoggedModelsNoticeRef = useRef<string | null>(null);
    useEffect(() => {
        if (modelsNotice && modelsNotice !== lastLoggedModelsNoticeRef.current) {
            lastLoggedModelsNoticeRef.current = modelsNotice;
            addLog('warning', modelsNotice);
        }
    }, [modelsNotice, addLog]);

    useEffect(() => {
        if ((lastConnectionError || status === ConnectionStatus.ERROR) && pendingVoiceUiPayloadRef.current) {
            const pendingPayload = pendingVoiceUiPayloadRef.current;
            pendingVoiceUiPayloadRef.current = null;
            if (pendingPayload.text) {
                addLog('warning', `Live session unavailable (${lastConnectionError?.userMessage || 'connection error'}). Falling back to ${childAgentModelMeta.id} for typed chat.`);
                void textAgent.processMessage(pendingPayload.text, activeChatId);
            }
        }
    }, [lastConnectionError, status, childAgentModelMeta.id, activeChatId, addLog, textAgent]);

    useEffect(() => {
        configureVoiceDelegationManager({
            checkTextAccess: () => checkAccess('text'),
            getUserProfile: () => userProfile,
            getMarkdownNotesPath: () => markdownNotesPath,
            getMemories: () => memories,
            getThinkingEnabled: () => thinkingEnabled,
            getChildAgentModelId: () => childAgentModelMeta.id || CHILD_AGENT_MODEL_ID,
            getChildAgentProvider: () => childAgentModelMeta.provider,
            getSetMessages: () => setMessages,
            getAddLog: () => addLog,
            onImageGenerated: handleImageGenerated,
            onDiagramGenerated: handleDiagramGenerated,
            onDashboardUpdated: handleDashboardUpdate,
            onNotesUpdated: setNotes,
            onTasksUpdated: setTasks,
            onMemoriesUpdated: handleMemoriesUpdated,
            onYouTubePlay: handleYouTubePlay,
        });
    }, [
        addLog,
        checkAccess,
        handleDashboardUpdate,
        handleDiagramGenerated,
        handleImageGenerated,
        handleMemoriesUpdated,
        handleYouTubePlay,
        markdownNotesPath,
        memories,
        setMessages,
        setNotes,
        setTasks,
        childAgentModelMeta,
        thinkingEnabled,
        userProfile,
    ]);

    useEffect(() => {
        return () => {
            clearVoiceDelegationManager();
        };
    }, []);

    const previousVoiceStatusRef = useRef(status);

    useEffect(() => {
        if (previousVoiceStatusRef.current !== ConnectionStatus.CONNECTED && status === ConnectionStatus.CONNECTED) {
            setActiveBackgroundRuns([]);
            requestActiveRunsSync();
        }

        previousVoiceStatusRef.current = status;
    }, [status]);

    const flushPendingVoiceUiPayload = useCallback((payload: {
        text: string;
        attachments: { name: string, data: string, mimeType: string, path?: string }[];
    }) => {
        if (!payload) return;

        const trimmedText = payload.text.trim();
        if (payload.attachments.length > 0) {
            sendMultimodalMessage(trimmedText, payload.attachments, 'chat');
        } else if (trimmedText) {
            sendTextMessage(trimmedText, false, 'chat');
        } else {
            return;
        }

        pendingVoiceUiPayloadRef.current = null;
    }, [sendMultimodalMessage, sendTextMessage]);

    useEffect(() => {
        if (status === ConnectionStatus.CONNECTED && pendingVoiceUiPayloadRef.current) {
            const pendingPayload = pendingVoiceUiPayloadRef.current;
            flushPendingVoiceUiPayload(pendingPayload);
        }
    }, [status, flushPendingVoiceUiPayload]);

    // Keep active chat messages synced with live message state
    useEffect(() => {
        if (!hasLoadedChatsRef.current || !activeChatId) return;

        const currentMessages = messages || [];
        setVoiceHistory(currentMessages.slice(-40));

        setChats(prev => {
            const idx = prev.findIndex(c => c.id === activeChatId);
            if (idx === -1) return prev;

            const existing = prev[idx];
            const nextTitle = (
                (existing.title === 'New Chat' || existing.title === 'Untitled Session') &&
                currentMessages.some(m => m.role === 'user' && m.text?.trim())
            )
                ? (currentMessages.find(m => m.role === 'user' && m.text?.trim())?.text || 'New Chat')
                    .trim()
                    .split(/\s+/)
                    .slice(0, 6)
                    .join(' ')
                : existing.title;

            const hasMessageRefChange = existing.messages !== currentMessages;
            const hasMetaChange = existing.title !== (nextTitle || existing.title) || existing.model !== MAIN_ASSISTANT_MODEL_NAME;
            if (!hasMessageRefChange && !hasMetaChange) return prev;

            const updatedChat: Chat = {
                ...existing,
                title: nextTitle || existing.title,
                messages: currentMessages,
                timestamp: Date.now(),
                model: MAIN_ASSISTANT_MODEL_NAME
            };

            const updated = [...prev];
            updated[idx] = updatedChat;
            return updated;
        });
    }, [messages, activeChatId]);

    // Persist chats snapshot
    useEffect(() => {
        if (!hasLoadedChatsRef.current) return;
        electronAPI.invoke('save-chats', chats);
    }, [chats]);

    // Persist active chat pointer
    useEffect(() => {
        if (!activeChatId) return;
        localStorage.setItem(ACTIVE_CHAT_STORAGE_KEY, activeChatId);
    }, [activeChatId]);

    // On chat switch: load selected chat messages into active engine state once
    useEffect(() => {
        if (!activeChatId || !hasLoadedChatsRef.current) return;
        const nextChat = chatsRef.current.find(c => c.id === activeChatId);
        if (!nextChat) return;

        const nextMessages = (nextChat.messages || []) as Message[];
        setMessages(nextMessages);
        setVoiceHistory(nextMessages.slice(-40));
    }, [activeChatId, setMessages]);

    // Voice session reset on chat switch for clean context
    useEffect(() => {
        if (!chatSwitchInProgressRef.current) return;
        chatSwitchInProgressRef.current = false;

        if (status === ConnectionStatus.CONNECTED || status === ConnectionStatus.CONNECTING) {
            disconnect();
            setTimeout(() => {
                connect();
            }, 700);
        }
    }, [activeChatId, status, connect, disconnect]);



    // Wake Word Command queue
    const pendingWakeWordCommand = useRef<string | null>(null);

    // Handle Wake Word Detection
    useEffect(() => {
        if (!electronAPI) return;

        const unsubscribe = electronAPI.on('wake-word-detected', (data: any) => {
            console.log('Wake word event:', data);

            // Handle INFO logs from Python
            if (data.type === 'INFO') {
                addLog('info', `WakeWord Engine: ${data.msg}`);
                return;
            }

            // Handle ERROR logs from Python
            if (data.type === 'ERROR') {
                addLog('error', `WakeWord Engine Error: ${data.msg}`);
                return;
            }

            // Handle actual WAKE_WORD detection
            if (data.type === 'WAKE_WORD') {
                addLog('success', `Wake Word Detected: "${data.text}"`);

                if (data.command) {
                    pendingWakeWordCommand.current = data.command;
                }

                if (status === ConnectionStatus.DISCONNECTED) {
                    connect();
                } else if (status === ConnectionStatus.CONNECTED && data.command) {
                    sendTextMessage(data.command);
                    pendingWakeWordCommand.current = null;
                }
            }
        });

        return () => unsubscribe();
    }, [status, connect, sendTextMessage, addLog]);

    // Execute pending command once connected
    useEffect(() => {
        if (status === ConnectionStatus.CONNECTED && pendingWakeWordCommand.current) {
            sendTextMessage(pendingWakeWordCommand.current);
            pendingWakeWordCommand.current = null;
        }
    }, [status, sendTextMessage]);

    const handleManualChatSend = useCallback(async () => {
        const text = chatInput.trim();
        const payload = {
            text,
            attachments: attachedFiles.map(file => ({ ...file }))
        };

        if (!activeChatId || (!payload.text && payload.attachments.length === 0)) return;

        if (status !== ConnectionStatus.CONNECTED) {
            if ((lastConnectionError || status === ConnectionStatus.ERROR) && payload.text) {
                setChatInput('');
                setAttachedFiles([]);
                addLog('warning', `Live session unavailable (${lastConnectionError?.userMessage || 'connection error'}). Replying via ${childAgentModelMeta.id}.`);
                void textAgent.processMessage(payload.text, activeChatId);
                return;
            }

            pendingVoiceUiPayloadRef.current = payload;
            setChatInput('');
            setAttachedFiles([]);

            if (status === ConnectionStatus.CONNECTING) {
                addLog('info', 'Gemini Live session is connecting. Typed chat is queued and will send automatically.');
                return;
            }

            addLog('info', 'Initializing Live session for typed chat...');
            void Promise.resolve(connect());
            return;
        }

        setChatInput('');
        setAttachedFiles([]);
        flushPendingVoiceUiPayload(payload);
    }, [
        chatInput,
        attachedFiles,
        activeChatId,
        status,
        lastConnectionError,
        childAgentModelMeta.id,
        textAgent,
        connect,
        addLog,
        flushPendingVoiceUiPayload,
        setAttachedFiles
    ]);

    const handleNewChat = useCallback(async () => {
        const newChat = createChatSession('New Chat');
        setChats(prev => [newChat, ...prev]);
        setActiveChatId(newChat.id);
        setChatInput('');
        setMessages([]);
        setVoiceHistory([]);
        chatSwitchInProgressRef.current = true;
    }, [setMessages]);

    const handleSwitchChat = useCallback(async (chatId: string) => {
        if (!chatId || chatId === activeChatId) return;
        setActiveChatId(chatId);
        setChatInput('');
        chatSwitchInProgressRef.current = true;
    }, [activeChatId]);

    const handleDeleteChat = useCallback(async (chatId: string) => {
        const currentChats = chats;
        if (currentChats.length <= 1) return;

        const filtered = currentChats.filter(c => c.id !== chatId);
        if (filtered.length === currentChats.length) return;

        let nextActiveId = activeChatId;
        if (activeChatId === chatId) {
            nextActiveId = filtered[0].id;
            chatSwitchInProgressRef.current = true;
        }

        setChats(filtered);
        setActiveChatId(nextActiveId);
        setChatInput('');
    }, [chats, activeChatId]);

    const refreshDashboard = useCallback(() => {
        if (status === ConnectionStatus.CONNECTED) {
            setIsDashboardLoading(true);
            const prompt = `[SYSTEM_INIT_FETCH] Search for today's top 5 headlines and weather in ${userProfile.location || 'my area'} based on my interests: ${dashboardSettings.interests.join(', ')}. 
      Use the update_dashboard tool to provide the information. Do not respond verbally unless I ask.`;
            sendTextMessage(prompt, true);
        }
    }, [status, userProfile.location, dashboardSettings.interests, sendTextMessage]);





    const handleNativeFileSelect = async () => {
        if (attachedFiles.length >= 5) {
            alert("You can only attach up to 5 files at a time.");
            return;
        }

        try {
            const results = await electronAPI.invoke('pick-and-read-files');
            if (results && results.length > 0) {
                const spaceLeft = 5 - attachedFiles.length;
                const newFiles = results.slice(0, spaceLeft);
                setAttachedFiles(prev => [...prev, ...newFiles]);
            }
        } catch (err) {
            console.error("Failed to pick files:", err);
        }
    };

    const removeFile = (idx: number) => {
        setAttachedFiles(prev => prev.filter((_, i) => i !== idx));
    };

    // Scroll to bottom of transcription
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages]);

    // Camera & Screen State & Refs
    const [isCameraOn, setIsCameraOn] = useState(false);
    const [isCameraLoading, setIsCameraLoading] = useState(false);
    const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);

    const [isScreenSharing, setIsScreenSharing] = useState(false);
    const [isScreenLoading, setIsScreenLoading] = useState(false);
    const [screenStream, setScreenStream] = useState<MediaStream | null>(null);

    const videoRef = useRef<HTMLVideoElement>(null);
    const previewVideoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);


    const toggleCamera = async () => {
        if (isCameraOn) {
            if (cameraStream) {
                cameraStream.getTracks().forEach(track => track.stop());
            }
            setCameraStream(null);
            setIsCameraOn(false);
            setIsCameraLoading(false);
            addLog('info', 'Visual source stopped: camera share disabled.');
        } else {
            try {
                setIsCameraLoading(true);
                // Turn off screen share if it's on to avoid conflicts
                if (isScreenSharing) {
                    if (screenStream) screenStream.getTracks().forEach(t => t.stop());
                    setScreenStream(null);
                    setIsScreenSharing(false);
                    addLog('info', 'Visual source switched: screen share stopped before camera share.');
                }

                const stream = await navigator.mediaDevices.getUserMedia({
                    video: {
                        width: { ideal: 1280 },
                        height: { ideal: 720 },
                        frameRate: { ideal: 30 }
                    }
                });
                setCameraStream(stream);
                setIsCameraOn(true);
                setIsCameraLoading(false);
                addLog('info', 'Visual source active: camera share started (JPEG frames at 1 FPS).');
                if (status === ConnectionStatus.CONNECTED) {
                    sendTextMessage("[SYSTEM] User has started sharing their camera feed. You can now see through their camera.", true);
                }
            } catch (err) {
                console.error("Camera access denied:", err);
                setIsCameraLoading(false);
                alert("Please allow camera access to use visual AI features.");
            }
        }
    };

    const toggleScreenShare = async () => {
        if (isScreenSharing) {
            if (screenStream) {
                screenStream.getTracks().forEach(track => track.stop());
            }
            setScreenStream(null);
            setIsScreenSharing(false);
            setIsScreenLoading(false);
            addLog('info', 'Visual source stopped: screen share disabled.');
        } else {
            try {
                setIsScreenLoading(true);
                // Turn off camera if it's on to avoid conflicts
                if (isCameraOn) {
                    if (cameraStream) cameraStream.getTracks().forEach(t => t.stop());
                    setCameraStream(null);
                    setIsCameraOn(false);
                    addLog('info', 'Visual source switched: camera share stopped before screen share.');
                }

                const sources = await electronAPI.invoke('get-screen-sources');
                // For simplicity, we choose the primary screen (usually the first one)
                const screenSource = sources.find((s: any) => s.name === 'Entire Screen' || s.name === 'Screen 1') || sources[0];

                if (!screenSource) throw new Error("No screen source found");

                const stream = await navigator.mediaDevices.getUserMedia({
                    audio: false,
                    video: {
                        mandatory: {
                            chromeMediaSource: 'desktop',
                            chromeMediaSourceId: screenSource.id,
                            minWidth: 1280,
                            maxWidth: 1920,
                            minHeight: 720,
                            maxHeight: 1080
                        }
                    } as any
                });

                setScreenStream(stream);
                setIsScreenSharing(true);
                setIsScreenLoading(false);
                addLog('info', 'Visual source active: screen share started (JPEG frames at 1 FPS).');
                if (status === ConnectionStatus.CONNECTED) {
                    sendTextMessage("[SYSTEM] User is now sharing their entire screen. You can now see their computer screen and assist with what's visible.", true);
                }
            } catch (err) {
                console.error("Screen share access denied:", err);
                setIsScreenLoading(false);
                alert("Please allow screen access to use screen-sharing AI features.");
            }
        }
    };

    // Smart frame capture: 1 FPS with diff detection to skip unchanged frames (cost saving).
    // Resolution: 640x480 @ JPEG 0.7 — readable text, balanced token cost with MEDIA_RESOLUTION_LOW.
    const lastFrameSigRef = useRef<string>('');
    useEffect(() => {
        let interval: NodeJS.Timeout;
        const activeStream = cameraStream || screenStream;
        const isActive = isCameraOn || isScreenSharing;

        if (isActive && status === ConnectionStatus.CONNECTED && activeStream) {
            interval = setInterval(() => {
                if (videoRef.current && canvasRef.current) {
                    const canvas = canvasRef.current;
                    const video = videoRef.current;
                    if (video.readyState < 2) return; // HAVE_CURRENT_DATA — skip if video not ready
                    const context = canvas.getContext('2d');
                    if (context) {
                        canvas.width = 640;
                        canvas.height = 480;
                        context.drawImage(video, 0, 0, 640, 480);
                        const base64Image = canvas.toDataURL('image/jpeg', 0.7);
                        const rawBase64 = base64Image.split(',')[1];
                        // Cheap diff: skip if frame hasn't visually changed (save tokens)
                        const sig = rawBase64.length + ':' + rawBase64.slice(0, 80) + rawBase64.slice(-80);
                        if (sig === lastFrameSigRef.current) return;
                        lastFrameSigRef.current = sig;
                        sendVideoFrame(rawBase64);
                    }
                }
            }, 1000);
        }

        return () => {
            if (interval) clearInterval(interval);
            lastFrameSigRef.current = '';
        };
    }, [isCameraOn, isScreenSharing, status, cameraStream, screenStream, sendVideoFrame]);

    useEffect(() => {
        const activeStream = cameraStream || screenStream;
        if ((isCameraOn || isScreenSharing) && activeStream) {
            const bindStream = async (el: HTMLVideoElement | null) => {
                if (!el) return;
                if (el.srcObject !== activeStream) {
                    el.srcObject = activeStream;
                }
                try {
                    await el.play();
                } catch (_) { }
            };

            bindStream(videoRef.current);
            bindStream(previewVideoRef.current);
        }
    }, [isCameraOn, isScreenSharing, cameraStream, screenStream]);

    const [leftWidth, setLeftWidth] = useState(400);
    const [rightWidth, setRightWidth] = useState(510);
    const [windowWidth, setWindowWidth] = useState(window.innerWidth);

    // Track window resize
    useEffect(() => {
        const handleResize = () => setWindowWidth(window.innerWidth);
        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    const [isResizingLeft, setIsResizingLeft] = useState(false);
    const [isResizingRight, setIsResizingRight] = useState(false);

    // --- Sidebar Compression Logic ---
    const CENTER_MIN_WIDTH = 800; // Drastically increased to Protect Center Panel (User Request)
    const SIDEBAR_MIN_WIDTH = 60; // Allow shrinking to icon-only width
    const COLLAPSE_THRESHOLD = 0; // Smooth shrink to zero without snapping

    const currentRightWidth = useMemo(() => {
        if (isResizingRight) return rightWidth;
        // leftWidth is not currently rendered as a fixed panel, so we exclude it from calculation
        const availableSpace = windowWidth - CENTER_MIN_WIDTH;
        if (availableSpace >= rightWidth) return rightWidth;
        // If space is very small, we just clamp it to available space (or 0 if negative)
        return Math.max(0, Math.min(availableSpace, rightWidth)); 
    }, [windowWidth, rightWidth, isResizingRight]);

    // Left width logic retained for potential future use but currently isolated
    const currentLeftWidth = useMemo(() => {
        return 0; 
    }, []);

    const startResizingLeft = useCallback(() => setIsResizingLeft(true), []);
    const startResizingRight = useCallback(() => setIsResizingRight(true), []);

    const resize = useCallback((e: MouseEvent) => {
        if (isResizingLeft) {
            const newWidth = e.clientX;
            if (newWidth > 200 && newWidth < 600) setLeftWidth(newWidth);
        } else if (isResizingRight) {
            const newWidth = window.innerWidth - e.clientX;
            if (newWidth > 200 && newWidth < 510) setRightWidth(newWidth);
        }
    }, [isResizingLeft, isResizingRight]);

    useEffect(() => {
        if (isResizingLeft || isResizingRight) {
            const stopResizing = () => {
                setIsResizingLeft(false);
                setIsResizingRight(false);
            };
            window.addEventListener('mousemove', resize);
            window.addEventListener('mouseup', stopResizing);
            document.body.style.cursor = 'col-resize';
            return () => {
                window.removeEventListener('mousemove', resize);
                window.removeEventListener('mouseup', stopResizing);
                document.body.style.cursor = '';
            };
        }
    }, [isResizingLeft, isResizingRight, resize]);

    const triggerMicToast = useCallback(() => {
        setMicToast(true);
        if (micToastTimerRef.current !== null) {
            window.clearTimeout(micToastTimerRef.current);
        }
        micToastTimerRef.current = window.setTimeout(() => {
            setMicToast(false);
        }, 4500);
    }, []);

    const openMicrophoneSettings = useCallback(() => {
        setMicToast(false);
        setSettingsSection('microphone');
        setIsSettingsModalOpen(true);
    }, []);

    const handleToggleMic = useCallback(() => {
        if (micStatus === 'missing' || micStatus === 'denied' || audioInputDevices.length === 0) {
            triggerMicToast();
            return;
        }
        toggleMic();
    }, [micStatus, audioInputDevices.length, triggerMicToast, toggleMic]);

    const handleStartStop = () => {
        if (status === ConnectionStatus.CONNECTED) {
            disconnect();
        } else {
            if (micStatus === 'missing' || micStatus === 'denied' || audioInputDevices.length === 0) {
                triggerMicToast();
            }
            connect();
        }
    };

    return {
        activeTab, setActiveTab,
        inputMode, setInputMode,
        isLoading, setIsLoading,
        isInitialLoading, setIsInitialLoading,
        isVisualizing, setIsVisualizing,
        isAISpeaking, setIsAISpeaking,
        generatedImage, setGeneratedImage,
        generatedDiagram, setGeneratedDiagram,
        isMemoryModalOpen, setIsMemoryModalOpen,
        isUserModalOpen, setIsUserModalOpen,
        isHistoryModalOpen, setIsHistoryModalOpen,
        isDashboardModalOpen, setIsDashboardModalOpen,
        isSettingsModalOpen, setIsSettingsModalOpen,
        settingsSection, setSettingsSection,
        error, setError,
        hasCheckedKey, setHasCheckedKey,
        isVisualHubExpanded, setIsVisualHubExpanded,
        mainAssistantModel, setMainAssistantModel,
        childAgentModel, setChildAgentModel,
        mainAssistantModelMeta,
        childAgentModelMeta,
        rightPanelMode, setRightPanelMode,
        centerView, setCenterView,
        memories, setMemories, userProfile, setUserProfile, newMemoryInput, setNewMemoryInput,
        handleUpdateProfile, handleAddMemory, handleDeleteMemory,
        dashboardSettings, setDashboardSettings, handleUpdateDashboardSettings,
        importedFolders, setImportedFolders, handleImportFolder, handleOpenFolder, handleRemoveFolder,
        editingFolderIdx, setEditingFolderIdx, tempFolderName, setTempFolderName, handleStartRename, handleFinishRename,
        notes, setNotes, tasks, setTasks, handleSaveNote, handleDeleteNote, handleSaveTasks,
        dashboardData, setDashboardData, isDashboardLoading, setIsDashboardLoading, refreshDashboard,
        activeVideoId, setActiveVideoId,
        isCameraOn, setIsCameraOn,
        isCameraLoading, setIsCameraLoading,
        cameraStream, setCameraStream,
        isScreenSharing, setIsScreenSharing,
        isScreenLoading, setIsScreenLoading,
        screenStream, setScreenStream,
        videoRef, previewVideoRef, canvasRef,
        leftWidth, setLeftWidth,
        rightWidth, setRightWidth,
        windowWidth, setWindowWidth,
        isResizingLeft, setIsResizingLeft,
        isResizingRight, setIsResizingRight,
        currentRightWidth, currentLeftWidth,
        messages, logs, status, connected: status === ConnectionStatus.CONNECTED,
        chats, activeChatId, handleNewChat, handleSwitchChat, handleDeleteChat,
        attachedFiles, setAttachedFiles, chatInput, setChatInput,
        markdownNotesPath,
        voiceHistory, handleDeleteHistoryItem, handleClearHistory,
        activeBackgroundRuns,
        handleManualChatSend,
        isTextAgentProcessing: textAgent.isProcessing,
        lastConnectionError,
        micStatus,
        micNotice,
        audioInputDevices,
        selectedMicId,
        setSelectedMicId,
        refreshAudioDevices,
        retryConnect,
        modelsNotice,
        handleNativeFileSelect, removeFile,
        messagesEndRef, fileInputRef, memoryInputRef,
        startResizingLeft, startResizingRight,
        playClick,
        connect, disconnect, handleStartStop,
        analyser, micAnalyser,
        currentOutput, isThinking, currentThought,
        thinkingEnabled, setThinkingEnabled, voiceAssistantMode,
        sendTextMessage, sendMultimodalMessage, sendVideoFrame,
        isStreamingOpenRouter, stopOpenRouterChat,
        setMessages, currentTokenUsage, maxTokenWindow,
        chatContextUsage, chatContextLimit,
        bootstrapContextUsage, bootstrapContextLimit,
        voiceContextUsage, voiceContextLimit,
        voiceBootstrapMetrics, voiceSessionBootstrapState,
        liveCompressionTriggerTokens, liveCompressionTargetTokens,
        accountAccessState, setAccountAccessState,
        isMicMuted, toggleMic: handleToggleMic,
        micToast, dismissMicToast: () => setMicToast(false), openMicrophoneSettings,
        vaultPath, setVaultPath,
        addLog,
        sendOpenRouterChat,
        toggleCamera,
        toggleScreenShare
    };
};

