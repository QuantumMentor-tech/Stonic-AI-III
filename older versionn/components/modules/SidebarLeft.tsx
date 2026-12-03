import { Camera, CameraOff, Monitor, MonitorOff } from 'lucide-react';
import TodayHeadlines from '../TodayHeadlines';
import { useAudio } from '../../hooks/useAudio';


interface SidebarLeftProps {
    currentWidth: number;
    isResizing: boolean;
    isCameraOn: boolean;
    isCameraLoading: boolean;
    isScreenShareOn: boolean;
    isScreenShareLoading: boolean;
    videoRef: React.RefObject<HTMLVideoElement | null>;
    screenVideoRef: React.RefObject<HTMLVideoElement | null>;
    canvasRef: React.RefObject<HTMLCanvasElement | null>;
    screenCanvasRef: React.RefObject<HTMLCanvasElement | null>;
    gestureCanvasRef: React.RefObject<HTMLCanvasElement | null>;
    activeGestureName: string | null;
    toggleCamera: () => void;
    toggleScreenShare: () => void;
    onStartResizing: () => void;
    dashboardData: any;
    isDashboardLoading: boolean;
    setIsUserModalOpen: (open: boolean) => void;
    setIsDashboardModalOpen: (open: boolean) => void;
    refreshDashboard: () => void;
}

const SidebarLeft: React.FC<SidebarLeftProps> = ({
    currentWidth,
    isResizing,
    isCameraOn,
    isCameraLoading,
    isScreenShareOn,
    isScreenShareLoading,
    videoRef,
    screenVideoRef,
    canvasRef,
    screenCanvasRef,
    gestureCanvasRef,
    activeGestureName,
    toggleCamera,
    toggleScreenShare,
    onStartResizing,
    dashboardData,
    isDashboardLoading,
    setIsUserModalOpen,
    setIsDashboardModalOpen,
    refreshDashboard
}) => {
    const { playClick } = useAudio();
    return (

        <>
            <aside
                style={{
                    width: currentWidth,
                    paddingLeft: currentWidth > 0 ? undefined : 0,
                    paddingRight: currentWidth > 0 ? undefined : 0,
                    opacity: currentWidth > 0 ? 1 : 0
                }}
                className={`flex border-r border-white/[0.03] flex-col p-0 lg:p-6 gap-6 shrink-0 bg-j-panel/90 backdrop-blur-3xl ${isResizing ? '' : 'sidebar-transition'} overflow-hidden relative shadow-2xl`}
            >
                {/* 1. Visual Context Panel */}
                <div className="h-[320px] w-full rounded-3xl border border-white/[0.1] bg-j-surface/40 flex flex-col items-center justify-center relative overflow-hidden group shadow-lg">
                    <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_rgba(0,229,255,0.05),transparent_75%)]"></div>

                    {isScreenShareOn ? (
                        <>
                            <video
                                ref={screenVideoRef}
                                autoPlay
                                playsInline
                                muted
                                className="absolute inset-0 w-full h-full object-cover rounded-3xl"
                                style={{ opacity: isScreenShareLoading ? 0 : 1 }}
                            />
                            {isScreenShareLoading && (
                                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/40 backdrop-blur-sm z-10 transition-opacity">
                                    <div className="w-8 h-8 border-2 border-j-cyan border-t-transparent rounded-full animate-spin mb-2"></div>
                                    <span className="text-[10px] text-j-cyan font-mono uppercase tracking-widest">Sharing Screen...</span>
                                </div>
                            )}
                            <div className="absolute top-4 left-4 px-3 py-1.5 rounded-full bg-black/55 border border-j-cyan/25 backdrop-blur-md z-20">
                                <span className="text-[10px] text-j-cyan font-mono uppercase tracking-[0.3em]">Screen Live</span>
                            </div>
                        </>
                    ) : (
                        <div className="flex flex-col items-center">
                            <MonitorOff size={56} className="text-j-text-muted mb-4 opacity-40 group-hover:opacity-80 transition-opacity" />
                            <span className="text-j-text-muted text-base tracking-wider font-light">visual share offline</span>
                        </div>
                    )}

                    {isCameraOn && (
                        <div className={`absolute ${isScreenShareOn ? 'bottom-4 left-4 w-28 h-20 border border-j-cyan/25 shadow-[0_0_25px_rgba(0,229,255,0.15)]' : 'inset-0'} rounded-2xl overflow-hidden z-10`}>
                            <video
                                ref={videoRef}
                                autoPlay
                                playsInline
                                muted
                                className="absolute inset-0 w-full h-full object-cover"
                                style={{ opacity: isCameraLoading ? 0 : 1 }}
                            />
                            
                            {/* Tracking Canvas Overlay */}
                            <canvas
                                ref={gestureCanvasRef}
                                className="absolute inset-0 w-full h-full pointer-events-none"
                            />
                            
                            {/* Hand Gesture Badge */}
                            {activeGestureName && !isCameraLoading && (
                                <div className="absolute top-2 right-2 px-3 py-1 bg-black/60 backdrop-blur-md rounded-full border border-j-cyan/50 shadow-[0_0_15px_rgba(0,229,255,0.3)] z-30 flex items-center justify-center animate-in fade-in zoom-in duration-300">
                                    <span className="text-[10px] text-j-cyan font-mono font-bold uppercase tracking-widest whitespace-nowrap">
                                        ✋ {activeGestureName.replace('_', ' ')}
                                    </span>
                                </div>
                            )}
                            {isCameraLoading && (
                                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/50 backdrop-blur-sm">
                                    <div className="w-6 h-6 border-2 border-j-cyan border-t-transparent rounded-full animate-spin mb-1"></div>
                                    <span className="text-[8px] text-j-cyan font-mono uppercase tracking-widest">Waking Up...</span>
                                </div>
                            )}
                            {isScreenShareOn && (
                                <div className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-black/60 border border-white/10">
                                    <span className="text-[8px] text-white/80 font-mono uppercase tracking-[0.25em]">Cam</span>
                                </div>
                            )}
                        </div>
                    )}

                    <div className="absolute inset-0 pointer-events-none border-2 border-j-cyan/20 rounded-3xl animate-pulse"></div>

                    <div className="absolute bottom-4 right-4 flex items-center gap-3 z-20">
                        <button
                            onClick={() => { playClick(); toggleScreenShare(); }}
                            disabled={isScreenShareLoading}
                            className={`p-3 rounded-full border backdrop-blur-md transition-all ${isScreenShareOn
                                ? 'bg-j-cyan/10 border-j-cyan/50 text-j-cyan shadow-[0_0_15px_rgba(0,229,255,0.2)]'
                                : isScreenShareLoading
                                    ? 'bg-j-amber/10 border-j-amber/50 text-j-amber animate-pulse'
                                    : 'bg-white/5 border-white/10 text-j-text-muted hover:text-white'
                                } ${isScreenShareLoading ? 'cursor-wait' : 'cursor-pointer hover:scale-105 active:scale-95'}`}
                            title={isScreenShareOn ? 'Stop screen share' : 'Start screen share'}
                        >
                            {isScreenShareOn ? <Monitor size={20} /> : <MonitorOff size={20} />}
                        </button>

                        <button
                            onClick={() => { playClick(); toggleCamera(); }}
                            disabled={isCameraLoading}
                            className={`p-3 rounded-full border backdrop-blur-md transition-all ${isCameraOn
                                ? 'bg-j-cyan/10 border-j-cyan/50 text-j-cyan shadow-[0_0_15px_rgba(0,229,255,0.2)]'
                                : isCameraLoading
                                    ? 'bg-j-amber/10 border-j-amber/50 text-j-amber animate-pulse'
                                    : 'bg-white/5 border-white/10 text-j-text-muted hover:text-white'
                                } ${isCameraLoading ? 'cursor-wait' : 'cursor-pointer hover:scale-105 active:scale-95'}`}
                            title={isCameraOn ? 'Stop camera' : 'Start camera'}
                        >
                            {isCameraOn ? <Camera size={20} /> : <CameraOff size={20} />}
                        </button>
                    </div>

                    <canvas ref={canvasRef} width={320} height={240} className="hidden" />
                    <canvas ref={screenCanvasRef} width={1280} height={720} className="hidden" />
                </div>

                {/* 2. Bottom Panel (News Feed) */}
                <TodayHeadlines
                    data={dashboardData}
                    loading={isDashboardLoading}
                    onMapClick={() => { playClick(); setIsUserModalOpen(true); }}
                    onSettingsClick={() => { playClick(); setIsDashboardModalOpen(true); }}
                    onRefresh={() => { playClick(); refreshDashboard(); }}
                />

            </aside>

            {/* Resize Handle */}
            {currentWidth > 0 && (
                <div
                    onMouseDown={onStartResizing}
                    className="hidden lg:flex w-2 bg-transparent cursor-col-resize z-40 transition-all absolute top-16 bottom-0 items-center justify-center group"
                    style={{ left: currentWidth - 4 }}
                >
                    <div className="w-[1px] h-32 bg-white/5 group-hover:bg-j-cyan/30 transition-all rounded-full scale-y-0 group-hover:scale-y-100 origin-center duration-500"></div>
                </div>
            )}
        </>
    );
};

export default SidebarLeft;
