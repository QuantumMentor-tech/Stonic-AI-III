import React from 'react';
import SidebarRight from '../modules/SidebarRight';
import { LiveStatusBanner } from '../modules/LiveStatusBanner';
import { ClassifiedLiveError } from '../../lib/live-error-classifier';
import { Chat, ConnectionStatus } from '../../types';

interface RightPanelProps {
    currentRightWidth: number;
    isResizingRight: boolean;
    rightPanelMode: 'chat' | 'terminal' | 'workspace' | 'tasks';
    setRightPanelMode: (mode: 'chat' | 'terminal' | 'workspace' | 'tasks') => void;
    notes?: any[];
    handleSaveNote?: (note: any) => void;
    handleDeleteNote?: (id: string) => void;
    tasks?: any[];
    handleSaveTasks?: (tasks: any[]) => void;
    messages: any[];
    logs: any[];
    status: ConnectionStatus;
    attachedFiles: any[];
    chatInput: string;
    setChatInput: (input: string) => void;
    handleManualChatSend: () => void;
    isTextAgentProcessing: boolean;
    chats: Chat[];
    activeChatId: string;
    handleNewChat: () => void;
    handleSwitchChat: (chatId: string) => void;
    handleDeleteChat: (chatId: string) => void;
    handleNativeFileSelect: () => void;
    setAttachedFiles: (files: any[] | ((prev: any[]) => any[])) => void;
    removeFile: (idx: number) => void;
    messagesEndRef: React.RefObject<HTMLDivElement | null>;
    startResizingRight: () => void;
    isThinking: boolean;
    currentThought: string | null;
    thinkingEnabled: boolean;
    setThinkingEnabled: (enabled: boolean) => void;
    mainAssistantModelLabel: string;
    childAgentModelLabel: string;
    currentOutput: string | null;
    isStreamingOpenRouter: boolean;
    stopOpenRouterChat: (runId?: string) => void;
    currentTokenUsage: number;
    maxTokenWindow: number;
    chatContextUsage: number;
    chatContextLimit: number;
    bootstrapContextUsage: number;
    bootstrapContextLimit: number;
    voiceContextUsage: number;
    voiceContextLimit: number;
    voiceBootstrapMetrics: {
        totalTokens: number;
        memoryTokens: number;
        replayTokens: number;
        replayTurns: number;
    };
    voiceSessionBootstrapState: 'fresh' | 'resumed' | 'fallback_rehydrated';
    liveCompressionTriggerTokens: number;
    liveCompressionTargetTokens: number;
    currentUser: { email: string; mode: string; plan: string; status: string; subscription_end?: string } | null;
    onManageSubscription: () => void;
    onLogout: () => void;
    lastConnectionError?: ClassifiedLiveError | null;
    micStatus?: 'ready' | 'missing' | 'denied';
    micNotice?: string | null;
    audioInputDevices?: Array<{ deviceId: string; label: string }>;
    selectedMicId?: string;
    onSelectMic?: (deviceId: string) => void;
    onRefreshMics?: () => void;
    onRetryConnect?: () => void;
    onOpenSettings?: () => void;
}

const RightPanel: React.FC<RightPanelProps> = ({
    currentRightWidth,
    isResizingRight,
    rightPanelMode,
    setRightPanelMode,
    notes,
    handleSaveNote,
    handleDeleteNote,
    tasks,
    handleSaveTasks,
    messages,
    logs,
    status,
    attachedFiles,
    chatInput,
    setChatInput,
    handleManualChatSend,
    isTextAgentProcessing,
    chats,
    activeChatId,
    handleNewChat,
    handleSwitchChat,
    handleDeleteChat,
    handleNativeFileSelect,
    setAttachedFiles,
    removeFile,
    messagesEndRef,
    startResizingRight,
    isThinking,
    currentThought,
    thinkingEnabled,
    setThinkingEnabled,
    mainAssistantModelLabel,
    childAgentModelLabel,
    currentOutput,
    isStreamingOpenRouter,
    stopOpenRouterChat,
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
    currentUser,
    onManageSubscription,
    onLogout,
    lastConnectionError = null,
    micStatus = 'ready',
    micNotice = null,
    audioInputDevices = [],
    selectedMicId = '',
    onSelectMic = () => {},
    onRefreshMics = () => {},
    onRetryConnect = () => {},
    onOpenSettings = () => {},
}) => {
    // User requested Voice Assistant messages and actions to be shown in Chat UI again
    // However, some internal system messages (like delegation logs) might be explicitly marked as hidden.
    const displayMessages = messages.filter((m: any) => !m.isHidden);

    return (
        <aside
            style={{ width: currentRightWidth }}
            className="hidden md:flex relative flex-col transition-all duration-100 bg-transparent min-w-[200px] max-w-[510px] shrink-0"
        >
            <LiveStatusBanner
                lastConnectionError={lastConnectionError}
                micStatus={micStatus}
                micNotice={micNotice}
                audioInputDevices={audioInputDevices}
                selectedMicId={selectedMicId}
                onSelectMic={onSelectMic}
                onRefreshMics={onRefreshMics}
                onRetryConnect={onRetryConnect}
                onOpenSettings={onOpenSettings}
            />
            <SidebarRight
                currentWidth={currentRightWidth}
                isResizing={isResizingRight}
                rightPanelMode={rightPanelMode}
                setRightPanelMode={setRightPanelMode}
                notes={notes}
                handleSaveNote={handleSaveNote}
                handleDeleteNote={handleDeleteNote}
                tasks={tasks}
                handleSaveTasks={handleSaveTasks}
                messages={displayMessages}
                logs={logs}
                status={status}
                attachedFiles={attachedFiles}
                chatInput={chatInput}
                setChatInput={setChatInput}
                handleManualChatSend={handleManualChatSend}
                isTextAgentProcessing={isTextAgentProcessing}
                chats={chats}
                activeChatId={activeChatId}
                handleNewChat={handleNewChat}
                handleSwitchChat={handleSwitchChat}
                handleDeleteChat={handleDeleteChat}
                handleNativeFileSelect={handleNativeFileSelect}
                setAttachedFiles={setAttachedFiles}
                removeFile={removeFile}
                messagesEndRef={messagesEndRef}
                onStartResizing={startResizingRight}
                isThinking={isThinking}
                currentThought={currentThought}
                thinkingEnabled={thinkingEnabled}
                setThinkingEnabled={setThinkingEnabled}
                mainAssistantModelLabel={mainAssistantModelLabel}
                childAgentModelLabel={childAgentModelLabel}
                currentOutput={currentOutput}
                isStreamingOpenRouter={isStreamingOpenRouter}
                stopOpenRouterChat={stopOpenRouterChat}
                currentTokenUsage={currentTokenUsage}
                maxTokenWindow={maxTokenWindow}
                chatContextUsage={chatContextUsage}
                chatContextLimit={chatContextLimit}
                bootstrapContextUsage={bootstrapContextUsage}
                bootstrapContextLimit={bootstrapContextLimit}
                voiceContextUsage={voiceContextUsage}
                voiceContextLimit={voiceContextLimit}
                voiceBootstrapMetrics={voiceBootstrapMetrics}
                voiceSessionBootstrapState={voiceSessionBootstrapState}
                liveCompressionTriggerTokens={liveCompressionTriggerTokens}
                liveCompressionTargetTokens={liveCompressionTargetTokens}
                currentUser={currentUser}
                onManageSubscription={onManageSubscription}
                onLogout={onLogout}
            />
        </aside>
    );
};

export default RightPanel;
