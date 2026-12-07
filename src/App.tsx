import React, { useRef, useState } from 'react';

import { useAppLogic } from './hooks/useAppLogic';

import MemoryModal from './components/modals/MemoryModal';
import HistoryModal from './components/modals/HistoryModal';
import UserProfileModal from './components/modals/UserProfileModal';
import DashboardSettingsModal from './components/modals/DashboardSettingsModal';
import SettingsModal from './components/modals/SettingsModal';
import SkillsManager from './components/SkillsManager';
import SoulManager from './components/SoulManager';
import LoadingScreen from './components/modules/LoadingScreen';
import YouTubePlayer from './components/modules/YouTubePlayer';
import EmbeddedBrowser from './components/modules/EmbeddedBrowser';
import LeftSidebar from './components/layout/LeftSidebar';
import CenterPanel from './components/layout/CenterPanel';
import RightPanel from './components/layout/RightPanel';
import Navbar from './components/layout/Navbar';

function App() {
    const {
        isAISpeaking,
        isMemoryModalOpen, setIsMemoryModalOpen,
        isUserModalOpen, setIsUserModalOpen,
        isHistoryModalOpen, setIsHistoryModalOpen,
        voiceHistory, handleDeleteHistoryItem, handleClearHistory,
        isDashboardModalOpen, setIsDashboardModalOpen,
        isSettingsModalOpen, setIsSettingsModalOpen,
        settingsSection, setSettingsSection,
        hasCheckedKey,
        isLoading,
        isInitialLoading, setIsInitialLoading,
        rightPanelMode, setRightPanelMode,
        centerView, setCenterView,
        mainAssistantModelMeta,
        childAgentModelMeta,
        memories,
        userProfile,
        newMemoryInput, setNewMemoryInput,
        dashboardSettings,
        notes, handleSaveNote, handleDeleteNote,
        tasks, handleSaveTasks,
        chatInput, setChatInput,
        activeBackgroundRuns,
        handleManualChatSend, isTextAgentProcessing,
        lastConnectionError, micStatus,
        audioInputDevices, selectedMicId, setSelectedMicId,
        refreshAudioDevices, retryConnect,
        micToast, dismissMicToast, openMicrophoneSettings,
        chats, activeChatId, handleNewChat, handleSwitchChat, handleDeleteChat,
        attachedFiles, setAttachedFiles,
        activeVideoId, setActiveVideoId,
        messagesEndRef,
        memoryInputRef,
        isCameraOn,
        isCameraLoading,
        isScreenSharing,
        isScreenLoading,
        videoRef, previewVideoRef, canvasRef,
        currentRightWidth,
        windowWidth,
        isResizingRight,
        playClick, handleUpdateDashboardSettings, handleUpdateProfile, handleAddMemory,
        handleDeleteMemory, handleNativeFileSelect, removeFile, toggleCamera, toggleScreenShare,
        startResizingRight, handleStartStop,
        connect, disconnect, status, messages, analyser, micAnalyser, currentOutput, isThinking,
        currentThought, thinkingEnabled, setThinkingEnabled, logs,
        isStreamingOpenRouter, stopOpenRouterChat,
        currentTokenUsage, maxTokenWindow,
        chatContextUsage, chatContextLimit,
        bootstrapContextUsage, bootstrapContextLimit,
        voiceContextUsage, voiceContextLimit,
        voiceBootstrapMetrics, voiceSessionBootstrapState,
        liveCompressionTriggerTokens, liveCompressionTargetTokens,
        isMicMuted, toggleMic,
        voiceAssistantMode,
        generatedImage, setGeneratedImage,
        generatedDiagram, setGeneratedDiagram,
        isVisualizing,
        isVisualHubExpanded, setIsVisualHubExpanded,
        dashboardData,
    } = useAppLogic();

    const [isSkillsModalOpen, setIsSkillsModalOpen] = useState(false);
    const [isSoulModalOpen, setIsSoulModalOpen] = useState(false);

    const svgContainerRef = useRef<HTMLDivElement>(null);
    const circleRef = useRef<HTMLDivElement>(null);

    // Native Window Routing: Check if this is a standalone player window
    const getParam = (name: string) => {
        const searchParams = new URLSearchParams(window.location.search);
        if (searchParams.has(name)) return searchParams.get(name);
        
        const hash = window.location.hash.substring(1);
        const hashParams = new URLSearchParams(hash);
        return hashParams.get(name);
    };

    const urlVideoId = getParam('videoId');
    const isPlayerMode = getParam('mode') === 'player';
    const isBrowserMode = getParam('mode') === 'browser';
    const urlInitialUrl = getParam('url');

    if (isPlayerMode && urlVideoId) {
        return (
            <div className="h-screen w-screen bg-transparent overflow-hidden">
                <YouTubePlayer 
                    videoId={urlVideoId} 
                    onClose={() => (window as any).electronAPI.invoke('close-window')}
                />
            </div>
        );
    }

    if (isBrowserMode) {
        return (
            <div className="h-screen w-screen bg-transparent overflow-hidden">
                <EmbeddedBrowser 
                    initialUrl={urlInitialUrl || undefined}
                    onClose={() => (window as any).electronAPI.invoke('close-window')}
                />
            </div>
        );
    }

    if (!hasCheckedKey) return <div className="h-screen w-screen bg-j-void" />;
    if (isInitialLoading) return <LoadingScreen onFinished={() => setIsInitialLoading(false)} />;
    if (isLoading) return <LoadingScreen />;

    return (
        <div className="h-screen w-screen bg-transparent text-j-text-primary font-sans overflow-hidden selection:bg-j-cyan/20 flex flex-col">
            <div className="absolute inset-0 bg-hex-grid opacity-[0.05] pointer-events-none z-0"></div>

            {/* Title Bar */}
            <Navbar />

            <div className="flex-1 flex flex-col relative z-10 bg-transparent p-4 min-h-0">

                <MemoryModal
                    isOpen={isMemoryModalOpen}
                    onClose={() => setIsMemoryModalOpen(false)}
                    memories={memories}
                    newMemoryInput={newMemoryInput}
                    setNewMemoryInput={setNewMemoryInput}
                    handleAddMemory={handleAddMemory}
                    handleDeleteMemory={handleDeleteMemory}
                    memoryInputRef={memoryInputRef}
                />
                <UserProfileModal
                    isOpen={isUserModalOpen}
                    onClose={() => setIsUserModalOpen(false)}
                    userProfile={userProfile}
                    handleUpdateProfile={handleUpdateProfile}
                />
                <HistoryModal
                    isOpen={isHistoryModalOpen}
                    onClose={() => setIsHistoryModalOpen(false)}
                    voiceHistory={voiceHistory}
                    handleDeleteHistoryItem={handleDeleteHistoryItem}
                    handleClearHistory={handleClearHistory}
                />
                <DashboardSettingsModal
                    isOpen={isDashboardModalOpen}
                    onClose={() => setIsDashboardModalOpen(false)}
                    dashboardSettings={dashboardSettings}
                    handleUpdateDashboardSettings={handleUpdateDashboardSettings}
                />
                <SettingsModal
                    isOpen={isSettingsModalOpen}
                    onClose={() => setIsSettingsModalOpen(false)}
                    initialSection={settingsSection}
                    micStatus={micStatus}
                    audioInputDevices={audioInputDevices}
                    selectedMicId={selectedMicId}
                    onSelectMic={setSelectedMicId}
                    onRefreshMics={refreshAudioDevices}
                />
                <SkillsManager
                    isOpen={isSkillsModalOpen}
                    onClose={() => setIsSkillsModalOpen(false)}
                />
                <SoulManager
                    isOpen={isSoulModalOpen}
                    onClose={() => setIsSoulModalOpen(false)}
                    isVoiceConnected={status === 'CONNECTED'}
                />

                <main className="flex-1 flex overflow-hidden z-10 relative bg-transparent gap-2 md:gap-4 h-full w-full">
                    {/* 1. Left Sidebar */}
                    <LeftSidebar 
                        isCameraOn={isCameraOn}
                        isScreenSharing={isScreenSharing}
                        previewVideoRef={previewVideoRef}
                        toggleCamera={toggleCamera}
                        toggleScreenShare={toggleScreenShare}
                        isCameraLoading={isCameraLoading}
                        isScreenLoading={isScreenLoading}
                        playClick={playClick}
                        newsData={dashboardData?.news}
                    />

                    {/* 2. Center Panel (Contains TopControls, MainAICircle, SubAgents, VisualHub) */}
                    <div className="flex-1 min-w-0 relative h-full flex flex-col">
                        <CenterPanel
                            isCameraOn={isCameraOn}
                            isScreenSharing={isScreenSharing}
                            videoRef={videoRef}
                            previewVideoRef={previewVideoRef}
                            canvasRef={canvasRef}
                            toggleCamera={toggleCamera}
                            toggleScreenShare={toggleScreenShare}
                            isCameraLoading={isCameraLoading}
                            isScreenLoading={isScreenLoading}
                            voiceAssistantMode={voiceAssistantMode}
                            status={status}
                            isAISpeaking={isAISpeaking}
                            analyser={analyser}
                            micAnalyser={micAnalyser}
                            handleStartStop={handleStartStop}
                            circleRef={circleRef}
                            windowWidth={windowWidth}
                            isMicMuted={isMicMuted}
                            activeBackgroundRuns={activeBackgroundRuns}
                            stopOpenRouterChat={stopOpenRouterChat}
                            toggleMic={toggleMic}
                            setIsMemoryModalOpen={setIsMemoryModalOpen}
                            setIsHistoryModalOpen={setIsHistoryModalOpen}
                            setIsSettingsModalOpen={setIsSettingsModalOpen}
                            playClick={playClick}
                            setIsSoulModalOpen={setIsSoulModalOpen}
                            setIsSkillsModalOpen={setIsSkillsModalOpen}
                            generatedImage={generatedImage}
                            generatedDiagram={generatedDiagram}
                            isVisualizing={isVisualizing}
                            isVisualHubExpanded={isVisualHubExpanded}
                            onToggleVisualHubExpand={() => setIsVisualHubExpanded(v => !v)}
                            onResetVisualHub={() => { setGeneratedImage(null); setGeneratedDiagram(null); }}
                        />
                    </div>

                    {/* 3. Right Panel (Chat, Notes, Logs) */}
                    <RightPanel
                        currentRightWidth={currentRightWidth}
                        isResizingRight={isResizingRight}
                        rightPanelMode={rightPanelMode}
                        setRightPanelMode={setRightPanelMode}
                        notes={notes}
                        handleSaveNote={handleSaveNote}
                        handleDeleteNote={handleDeleteNote}
                        tasks={tasks}
                        handleSaveTasks={handleSaveTasks}
                        messages={messages}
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
                        startResizingRight={startResizingRight}
                        isThinking={isThinking}
                        currentThought={currentThought}
                        thinkingEnabled={thinkingEnabled}
                        setThinkingEnabled={setThinkingEnabled}
                        mainAssistantModelLabel={mainAssistantModelMeta.name}
                        childAgentModelLabel={childAgentModelMeta.name}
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
                        currentUser={null}
                        onManageSubscription={() => {}}
                        onLogout={() => {}}
                        lastConnectionError={lastConnectionError}
                        onRetryConnect={retryConnect}
                        onOpenSettings={() => { setSettingsSection('api'); setIsSettingsModalOpen(true); }}
                    />
                </main>


                {activeVideoId && (
                    <YouTubePlayer
                        videoId={activeVideoId}
                        onClose={() => setActiveVideoId(null)}
                    />
                )}

                {micToast && (
                    <div className="fixed bottom-5 right-5 z-[250] flex items-center gap-3 px-4 py-2.5 rounded-xl border border-amber-500/30 bg-[#121216]/95 backdrop-blur-md shadow-2xl text-xs text-amber-100 animate-in fade-in slide-in-from-bottom-2 duration-200">
                        <span>No microphone found</span>
                        <button
                            type="button"
                            onClick={openMicrophoneSettings}
                            className="px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 text-white text-[11px] font-medium transition-colors"
                        >
                            Open Settings
                        </button>
                        <button
                            type="button"
                            onClick={dismissMicToast}
                            aria-label="Dismiss"
                            className="text-white/40 hover:text-white text-xs"
                        >
                            ×
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}

export default App;
