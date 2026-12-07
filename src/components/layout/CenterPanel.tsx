import React, { useRef } from 'react';
import AIGlobePortal from '../modules/AIGlobePortal';
import TopControls from '../dashboard/TopControls';
import SubAgentsPanel from '../modules/SubAgentsPanel';
import VisualHub from '../modules/VisualHub';
import { ActiveBackgroundRun } from '../../lib/background-agent-gateway';
import { VoiceAssistantMode } from '../../config/voice-assistant-mode';

interface CenterPanelProps {
    isCameraOn: boolean;
    isScreenSharing: boolean;
    videoRef: React.RefObject<HTMLVideoElement | null>;
    previewVideoRef: React.RefObject<HTMLVideoElement | null>;
    canvasRef: React.RefObject<HTMLCanvasElement | null>;
    toggleCamera: () => void;
    toggleScreenShare: () => void;
    isCameraLoading: boolean;
    isScreenLoading: boolean;
    voiceAssistantMode: VoiceAssistantMode;
    status: any;
    isAISpeaking: boolean;
    analyser: any;
    micAnalyser: any;
    handleStartStop: () => void;
    circleRef: React.RefObject<HTMLDivElement | null>;
    windowWidth: number;
    isMicMuted: boolean;
    toggleMic: () => void;
    setIsMemoryModalOpen: (open: boolean) => void;
    setIsHistoryModalOpen: (open: boolean) => void;
    setIsSettingsModalOpen: (open: boolean) => void;
    playClick: () => void;
    setIsSoulModalOpen?: (open: boolean) => void;
    setIsSkillsModalOpen?: (open: boolean) => void;
    activeBackgroundRuns: ActiveBackgroundRun[];
    stopOpenRouterChat: (runId?: string) => void;
    // Visual Hub props
    generatedImage: string | null;
    generatedDiagram: string | null;
    isVisualizing: boolean;
    isVisualHubExpanded: boolean;
    onToggleVisualHubExpand: () => void;
    onResetVisualHub: () => void;
}

const CenterPanel: React.FC<CenterPanelProps> = ({
    isCameraOn,
    isScreenSharing,
    videoRef,
    previewVideoRef,
    canvasRef,
    toggleCamera,
    toggleScreenShare,
    isCameraLoading,
    isScreenLoading,
    status,
    isAISpeaking,
    analyser,
    micAnalyser,
    handleStartStop,
    circleRef,
    windowWidth,
    isMicMuted,
    toggleMic,
    setIsMemoryModalOpen,
    setIsSettingsModalOpen,
    playClick,
    setIsSoulModalOpen,
    setIsSkillsModalOpen,
    activeBackgroundRuns,
    stopOpenRouterChat,
    generatedImage,
    generatedDiagram,
    isVisualizing,
    isVisualHubExpanded,
    onToggleVisualHubExpand,
    onResetVisualHub,
}) => {
    const subAgentsRef = useRef<HTMLDivElement>(null);

    // Dynamic gap based on window size to prevent overlapping
    const isSmall = windowWidth < 768;
    const isMedium = windowWidth >= 768 && windowWidth < 1280;
    const dynamicGap = isSmall ? 40 : isMedium ? 100 : 340;

    return (
        <section className="flex-1 flex flex-col min-w-0 min-h-0 relative h-full gap-4 md:gap-6 transition-all duration-300">

            {/* TOP SECTION – Controls + Globe */}
            <div className="flex-[0.9] flex items-center justify-center w-full min-h-0 relative z-20">
                <div 
                    className="flex items-center justify-center max-w-[1200px] w-full mx-auto relative pt-4 md:pt-8"
                    style={{ gap: dynamicGap }}
                >

                    <div className="w-[150px] md:w-[220px] shrink-0 z-0 flex flex-col justify-center">
                        <TopControls
                            setIsMemoryModalOpen={setIsMemoryModalOpen}
                            setIsSoulModalOpen={setIsSoulModalOpen}
                            setIsSkillsModalOpen={setIsSkillsModalOpen}
                            setIsSettingsModalOpen={setIsSettingsModalOpen}
                            playClick={playClick}
                            gapToGlobe={dynamicGap + 20}
                        />
                    </div>

                    <div className="relative z-10 flex flex-col items-center justify-center p-2 shrink-0 h-full transform scale-[0.8] md:scale-100 origin-center">
                        <video ref={videoRef} autoPlay playsInline muted className="hidden" aria-hidden="true" />
                        <canvas ref={canvasRef} width={640} height={480} className="hidden" aria-hidden="true" />
                        <AIGlobePortal
                            status={status}
                            isAISpeaking={isAISpeaking}
                            analyser={analyser}
                            micAnalyser={micAnalyser}
                            handleStartStop={handleStartStop}
                            portalRef={circleRef}
                            windowWidth={windowWidth}
                            isMicMuted={isMicMuted}
                            toggleMic={toggleMic}
                        />
                    </div>
                </div>
            </div>

            {/* BOTTOM SECTION – Unified Panel for Visual Hub | Sub Agents */}
            <div className="flex-[1.3] w-full flex flex-col md:flex-row relative z-10 min-h-0 mt-2 md:mt-8 p-3 md:p-5 gap-2 md:gap-4 rounded-[2rem] md:rounded-[2.5rem] border border-white/10 bg-[#060b0f]/60 backdrop-blur-3xl shadow-[0_4px_40px_rgba(0,0,0,0.5)]">
                
                {/* Left Side - Visual Hub */}
                <div className="flex-1 md:flex-[1.2] min-h-0 flex flex-col relative">
                    <VisualHub
                        isExpanded={isVisualHubExpanded}
                        onToggleExpand={onToggleVisualHubExpand}
                        generatedImage={generatedImage}
                        generatedDiagram={generatedDiagram}
                        isVisualizing={isVisualizing}
                        onReset={onResetVisualHub}
                    />
                </div>

                {/* Subtle Divider */}
                <div className="hidden md:block w-px bg-gradient-to-b from-transparent via-white/10 to-transparent my-4" />
                <div className="md:hidden h-px bg-gradient-to-r from-transparent via-white/10 to-transparent mx-4 my-2" />

                {/* Right Side - Sub Agents */}
                <div ref={subAgentsRef} className="flex-1 md:flex-[0.8] min-h-0 flex md:pl-2">
                    <SubAgentsPanel
                        runs={activeBackgroundRuns}
                        onStopRun={stopOpenRouterChat}
                    />
                </div>
            </div>

        </section>
    );
};

export default CenterPanel;
