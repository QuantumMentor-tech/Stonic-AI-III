import React, { useState } from 'react';
import {
    MessageSquare, Plus, History, Terminal
} from 'lucide-react';
import { ConnectionStatus, Chat } from '../../types';
import LogTerminal from '../LogTerminal';
import SidebarRightHistory from './SidebarRightHistory';
import { useAudio } from '../../hooks/useAudio';

// Modular sub-components
import ChatMessageList from './sidebar-right/ChatMessageList';
import ChatInputBox from './sidebar-right/ChatInputBox';
import ChatContextBar from './sidebar-right/ChatContextBar';
import TasksWorkspace from './TasksWorkspace';
import NotesSection from './NotesSection';

interface SidebarRightProps {
    currentWidth: number;
    isResizing: boolean;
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
    setChatInput: (val: string) => void;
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
    onStartResizing: () => void;
    isThinking?: boolean;
    currentThought?: string | null;
    thinkingEnabled?: boolean;
    setThinkingEnabled?: (enabled: boolean) => void;
    mainAssistantModelLabel?: string;
    childAgentModelLabel?: string;
    currentOutput?: string | null;
    selectedModel?: string;
    setSelectedModel?: (model: string) => void;
    isStreamingOpenRouter?: boolean;
    stopOpenRouterChat?: (runId?: string) => void;
    customModels?: { openRouter: string[], gemini: string[], openai: string[] };
    currentTokenUsage?: number;
    maxTokenWindow?: number;
    chatContextUsage?: number;
    chatContextLimit?: number;
    bootstrapContextUsage?: number;
    bootstrapContextLimit?: number;
    voiceContextUsage?: number;
    voiceContextLimit?: number;
    voiceBootstrapMetrics?: {
        totalTokens: number;
        memoryTokens: number;
        replayTokens: number;
        replayTurns: number;
    };
    voiceSessionBootstrapState?: 'fresh' | 'resumed' | 'fallback_rehydrated';
    liveCompressionTriggerTokens?: number;
    liveCompressionTargetTokens?: number;
    currentUser?: { email: string; mode: string; plan: string; status: string; subscription_end?: string } | null;
    onManageSubscription?: () => void;
    onLogout?: () => void;
}

const SidebarRight: React.FC<SidebarRightProps> = ({
    currentWidth,
    isResizing,
    rightPanelMode,
    setRightPanelMode,
    notes = [],
    handleSaveNote = () => {},
    handleDeleteNote = () => {},
    tasks = [],
    handleSaveTasks = () => {},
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
    onStartResizing,
    mainAssistantModelLabel,
    childAgentModelLabel,
    selectedModel = '',
    setSelectedModel = () => {},
    chatContextUsage = 0,
    chatContextLimit = 500000,
    bootstrapContextUsage = 0,
    bootstrapContextLimit = 9500,
    voiceContextUsage = 0,
    voiceContextLimit = 100000,
    voiceBootstrapMetrics = { totalTokens: 0, memoryTokens: 0, replayTokens: 0, replayTurns: 0 },
    voiceSessionBootstrapState = 'fresh',
    liveCompressionTriggerTokens = 102400,
    liveCompressionTargetTokens = 51200,
    currentUser = null,
    onManageSubscription = () => {},
    onLogout = () => {}
}) => {
    const { playClick } = useAudio();
    const [chatSubMode, setChatSubMode] = useState<'messages' | 'history'>('messages');

    return (
        <>
            {/* Resize Handle */}
            {currentWidth > 0 && (
                <div
                    onMouseDown={onStartResizing}
                    className="hidden xl:flex w-2 bg-transparent cursor-col-resize z-40 transition-all absolute top-0 bottom-0 left-0 items-center justify-center group"
                >
                    <div className="w-[1px] h-32 bg-white/5 group-hover:bg-j-cyan/30 transition-all rounded-full scale-y-0 group-hover:scale-y-100 origin-center duration-500"></div>
                </div>
            )}

            <div
                style={{ width: '100%', opacity: 1 }}
                className={`flex-1 flex flex-col min-h-0 bg-transparent ${isResizing ? '' : 'sidebar-transition'} relative p-0 h-full`}
            >
                {/* Floating Panel Container */}
                <div className="flex-1 flex flex-col min-h-0 bg-[#0b141b] rounded-[32px] border border-[rgba(0,229,255,0.10)] shadow-[0_0_40px_rgba(0,229,255,0.06),inset_0_1px_0_rgba(0,229,255,0.04)] relative overflow-hidden">
                    {/* Optional subtle grid or scanline (removed full dark overlay) */}
                    <div className="absolute inset-0 bg-scan-line opacity-[0.02] pointer-events-none"></div>

                    {/* Header */}
                    <div className={`flex flex-col shrink-0 relative z-[60] border-b border-[rgba(0,229,255,0.08)] pt-6 pb-4 px-6`}>
                        <div className={`flex items-center justify-between gap-4`}>
                            {/* Left: Tab Selection (chats | logs style) */}
                            <div className="flex items-center gap-4">
                                <button
                                    onClick={() => { playClick(); setRightPanelMode('chat'); if (chatSubMode === 'history') setChatSubMode('messages'); }}
                                    className={`text-[11px] font-bold uppercase tracking-[0.2em] transition-all duration-300 ${rightPanelMode === 'chat' ? 'text-white' : 'text-white/20 hover:text-white/40'}`}
                                >
                                    chats
                                </button>
                                <div className="h-3 w-[1px] bg-white/10"></div>
                                <button
                                    onClick={() => { playClick(); setRightPanelMode('terminal'); }}
                                    className={`text-[11px] font-bold uppercase tracking-[0.2em] transition-all duration-300 ${rightPanelMode === 'terminal' ? 'text-white' : 'text-white/20 hover:text-white/40'}`}
                                >
                                    logs
                                </button>
                                <div className="h-3 w-[1px] bg-white/10"></div>
                                <button
                                    onClick={() => { playClick(); setRightPanelMode('workspace'); }}
                                    className={`text-[11px] font-bold uppercase tracking-[0.2em] transition-all duration-300 ${rightPanelMode === 'workspace' ? 'text-white' : 'text-white/20 hover:text-white/40'}`}
                                >
                                    notes
                                </button>
                                <div className="h-3 w-[1px] bg-white/10"></div>
                                <button
                                    onClick={() => { playClick(); setRightPanelMode('tasks'); }}
                                    className={`text-[11px] font-bold uppercase tracking-[0.2em] transition-all duration-300 ${rightPanelMode === 'tasks' ? 'text-white' : 'text-white/20 hover:text-white/40'}`}
                                >
                                    tasks
                                </button>
                            </div>

                            {/* Right: Utility Actions (Plus/History) */}
                            {rightPanelMode === 'chat' && (
                                <div className="flex items-center gap-3 shrink-0">
                                    <button
                                        onClick={() => { playClick(); handleNewChat(); setChatSubMode('messages'); }}
                                        className="text-white/30 hover:text-j-cyan transition-all"
                                        title="New session"
                                    >
                                        <Plus size={18} />
                                    </button>
                                    <button
                                        onClick={() => { playClick(); setChatSubMode(chatSubMode === 'history' ? 'messages' : 'history'); }}
                                        className={`transition-all ${chatSubMode === 'history' ? 'text-j-cyan' : 'text-white/30 hover:text-white/60'}`}
                                        title="View history"
                                    >
                                        <History size={18} />
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Body */}
                    <div className="flex-1 flex flex-col min-h-0 relative z-10">
                        {rightPanelMode === 'chat' ? (
                            chatSubMode === 'history' ? (
                                <div className="flex-1 overflow-hidden flex flex-col px-6 py-4">
                                    <SidebarRightHistory
                                        chats={chats}
                                        activeChatId={activeChatId}
                                        onNewChat={() => { handleNewChat(); setChatSubMode('messages'); }}
                                        onSwitchChat={(id) => { handleSwitchChat(id); setChatSubMode('messages'); }}
                                        onDeleteChat={handleDeleteChat}
                                    />
                                </div>
                            ) : (
                                <ChatMessageList
                                    messages={messages}
                                    messagesEndRef={messagesEndRef}
                                />
                            )
                        ) : rightPanelMode === 'terminal' ? (
                            <div className="flex-1 overflow-hidden flex flex-col px-6 py-4">
                                <div className="flex-1 rounded-2xl overflow-hidden border border-white/5 bg-black/20 shadow-inner">
                                    <LogTerminal logs={logs} className="flex-1" />
                                </div>
                            </div>
                        ) : rightPanelMode === 'tasks' ? (
                            <div className="flex-1 overflow-hidden flex flex-col p-4">
                                <TasksWorkspace tasks={tasks} handleSaveTasks={handleSaveTasks} />
                            </div>
                        ) : (
                            <div className="flex-1 overflow-hidden flex flex-col relative">
                                <NotesSection
                                    notes={notes}
                                    onSaveNote={handleSaveNote}
                                    onDeleteNote={handleDeleteNote}
                                />
                            </div>
                        )}
                    </div>

                    {/* Footer Section (Chat Only) */}
                {rightPanelMode === 'chat' && chatSubMode === 'messages' && (
                    <div className="flex flex-col shrink-0 bg-j-panel/40 border-t border-j-cyan/20">
                        {/* Chat Input */}
                        <ChatInputBox
                            chatInput={chatInput}
                            setChatInput={setChatInput}
                            handleManualChatSend={handleManualChatSend}
                            isTextAgentProcessing={isTextAgentProcessing}
                            setAttachedFiles={setAttachedFiles}
                            attachedFiles={attachedFiles}
                            currentWidth={currentWidth}
                        />

                        {/* Context Bar + Model Selector (Now at the bottom) */}
                        <ChatContextBar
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
                            mainAssistantModelLabel={mainAssistantModelLabel || selectedModel}
                            childAgentModelLabel={childAgentModelLabel || selectedModel}
                            currentUser={currentUser}
                            status={status}
                            currentWidth={currentWidth}
                            playClick={playClick}
                        />

                        {/* Professional Footer Space */}
                        <div className="h-4 flex items-center justify-center opacity-10">
                            <div className="w-6 h-[1px] bg-white rounded-full"></div>
                        </div>
                    </div>
                )}
            </div>
        </div>
        </>
    );
};

export default SidebarRight;
