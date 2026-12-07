import { Loader2, Monitor, Camera, Video, AppWindow, Radio, CameraOff, RefreshCw, Map, Sliders } from 'lucide-react';
import RadarMap from './RadarMap';

const defaultNews = [
    {
        title: "Waiting for AI...",
        description: "Ask Cortexa to search for latest news and it will appear here automatically.",
    },
];

interface LeftSidebarProps {
    isCameraOn: boolean;
    isScreenSharing: boolean;
    previewVideoRef: React.RefObject<HTMLVideoElement | null>;
    toggleCamera: () => void;
    toggleScreenShare: () => void;
    isCameraLoading: boolean;
    isScreenLoading: boolean;
    playClick: () => void;
    newsData?: { title: string; description: string }[];
}

const NewsSkeleton = () => (
    <div className="flex flex-col gap-6 pt-2 overflow-hidden">
        {[1, 2, 3, 4].map((i) => (
            <div key={i} className="flex flex-col gap-3 pl-3 border-l border-white/5 relative group">
                {/* Title skeleton - Thinner and more subtle cyan */}
                <div className="h-1.5 bg-j-cyan/10 rounded-full w-2/3 relative overflow-hidden">
                    <div className="absolute inset-0 bg-gradient-to-r from-transparent via-j-cyan/10 to-transparent -translate-x-full animate-[shimmer_2s_infinite]"></div>
                </div>
                {/* Description lines - Very thin and faint */}
                <div className="space-y-2">
                    <div className="h-1 bg-white/[0.03] rounded-full w-full relative overflow-hidden">
                        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent -translate-x-full animate-[shimmer_2.5s_infinite]"></div>
                    </div>
                    <div className="h-1 bg-white/[0.03] rounded-full w-4/5 relative overflow-hidden">
                        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent -translate-x-full animate-[shimmer_2.5s_infinite_0.5s]"></div>
                    </div>
                </div>
            </div>
        ))}
    </div>
);

const LeftSidebar: React.FC<LeftSidebarProps> = ({
    isCameraOn,
    isScreenSharing,
    previewVideoRef,
    toggleCamera,
    toggleScreenShare,
    isCameraLoading,
    isScreenLoading,
    playClick,
    newsData,
}) => {
    const displayNews = (newsData && newsData.length > 0) ? newsData : defaultNews;
    return (
        <div className="hidden xl:flex w-[320px] 2xl:w-[380px] shrink-0 h-full flex-col relative overflow-hidden border border-[rgba(0,229,255,0.12)] bg-[#0b141b] rounded-[2rem] lg:rounded-[2.5rem] shadow-[0_0_40px_rgba(0,229,255,0.06),inset_0_1px_0_rgba(0,229,255,0.05)] group transition-all duration-300 hover:border-[rgba(0,229,255,0.20)]">
            
            {/* Ambient glow */}
            <div className="absolute inset-0 pointer-events-none z-0">
                <div className="absolute top-0 left-1/4 w-1/2 h-px bg-gradient-to-r from-transparent via-[#00e5ff]/30 to-transparent" />
            </div>

            {/* Corner accents */}
            <div className="absolute top-0 left-0 w-6 h-6 border-t border-l border-[#00e5ff]/20 rounded-tl-[2rem] pointer-events-none opacity-60 group-hover:opacity-100 transition-opacity z-10" />
            <div className="absolute top-0 right-0 w-6 h-6 border-t border-r border-[#00e5ff]/20 rounded-tr-[2rem] pointer-events-none opacity-60 group-hover:opacity-100 transition-opacity z-10" />
            <div className="absolute bottom-0 left-0 w-6 h-6 border-b border-l border-[#00e5ff]/20 rounded-bl-[2rem] pointer-events-none opacity-60 group-hover:opacity-100 transition-opacity z-10" />
            <div className="absolute bottom-0 right-0 w-6 h-6 border-b border-r border-[#00e5ff]/20 rounded-br-[2rem] pointer-events-none opacity-60 group-hover:opacity-100 transition-opacity z-10" />

            {/* Background grid */}
            <div className="absolute inset-0 opacity-[0.03] pointer-events-none z-0"
                style={{
                    backgroundImage: 'linear-gradient(rgba(0,229,255,1) 1px, transparent 1px), linear-gradient(90deg, rgba(0,229,255,1) 1px, transparent 1px)',
                    backgroundSize: '40px 40px'
                }}
            />

            {/* Top Camera & Screen Share Section */}
            <div className="relative z-10 flex flex-col gap-3 px-5 pt-5 pb-4 border-b border-white/[0.04]">
                
                {/* Section Header */}
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <Radio size={14} className="text-j-cyan animate-pulse" />
                        <h3 className="text-[10px] font-mono text-j-cyan tracking-widest uppercase font-bold">Media Link</h3>
                    </div>
                    <div className="flex gap-1">
                        <div className="w-1 h-1 rounded-full bg-j-cyan/40"></div>
                        <div className="w-1 h-1 rounded-full bg-j-cyan/40"></div>
                        <div className="w-1 h-1 rounded-full bg-j-cyan/20"></div>
                    </div>
                </div>

                {/* Video Feed Placeholder */}
                <div className="w-full h-[150px] rounded-2xl border border-[#00e5ff]/10 bg-[#0a1118]/40 relative overflow-hidden flex flex-col items-center justify-center group shadow-[inset_0_0_20px_rgba(0,0,0,0.4)]">
                     {(isCameraOn || isScreenSharing) ? (
                        <>
                            <div className="absolute top-3 left-3 z-20 flex gap-2">
                                {isCameraOn && <div className="px-2 py-0.5 rounded-md bg-red-500/80 backdrop-blur-md text-[8px] font-bold text-white uppercase tracking-wider animate-pulse flex items-center gap-1"><Video size={10} /> Live</div>}
                                {isScreenSharing && <div className="px-2 py-0.5 rounded-md bg-j-cyan/80 backdrop-blur-md text-[8px] font-bold text-black uppercase tracking-wider flex items-center gap-1"><AppWindow size={10} /> Screen</div>}
                            </div>
                            <video
                                ref={previewVideoRef}
                                autoPlay
                                playsInline
                                muted
                                className="absolute inset-0 w-full h-full object-cover rounded-2xl"
                            />
                        </>
                    ) : (
                        <div className="flex flex-col items-center gap-4 text-j-cyan/20 group-hover:text-j-cyan/40 transition-all duration-500">
                            <div className="relative">
                                <CameraOff size={36} strokeWidth={1} className="opacity-40" />
                                <div className="absolute inset-0 blur-lg bg-j-cyan/10 rounded-full animate-pulse"></div>
                            </div>
                            <span className="text-[9px] tracking-[0.3em] uppercase font-mono font-bold px-4 py-1.5 rounded-full bg-j-cyan/5 border border-j-cyan/10">
                                system offline
                            </span>
                        </div>
                    )}

                    {/* Integrated Controls Overlay */}
                    <div className="absolute bottom-3 right-3 z-20 flex gap-2">
                        <button 
                            onClick={() => { playClick(); toggleCamera(); }} 
                            disabled={isCameraLoading}
                            title="Toggle Camera"
                            className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-all duration-300 ${isCameraOn ? 'bg-j-cyan/20 border-j-cyan/40 text-j-cyan shadow-[0_0_15px_rgba(0,229,255,0.2)]' : 'bg-black/40 border-white/10 text-white/40 hover:bg-black/60 hover:text-white'}`}
                        >
                            {isCameraLoading ? <Loader2 size={16} className="animate-spin" /> : <Camera size={16} />}
                        </button>
                        <button 
                            onClick={() => { playClick(); toggleScreenShare(); }} 
                            disabled={isScreenLoading}
                            title="Toggle Screen Share"
                            className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-all duration-300 ${isScreenSharing ? 'bg-j-cyan/20 border-j-cyan/40 text-j-cyan shadow-[0_0_15px_rgba(0,229,255,0.2)]' : 'bg-black/40 border-white/10 text-white/40 hover:bg-black/60 hover:text-white'}`}
                        >
                            {isScreenLoading ? <Loader2 size={16} className="animate-spin" /> : <Monitor size={16} />}
                        </button>
                    </div>
                </div>
            </div>

            {/* Global Data Stream (RadarMap) Section */}
            <div className="relative z-10 w-full flex flex-col justify-center px-5 py-4 border-b border-white/[0.04]">
                <div className="flex items-center justify-between mb-3">
                     <h3 className="text-[10px] font-mono text-j-cyan tracking-widest uppercase font-bold flex items-center gap-2">
                        <span className="w-1.5 h-1.5 bg-j-cyan rounded-full animate-ping"></span>
                        Sat-Link Feed
                    </h3>
                </div>
                <div className="rounded-xl overflow-hidden border border-j-cyan/10 bg-[#0a1118]/80">
                    <RadarMap />
                </div>
            </div>

            {/* Today Headlines Section */}
            <div className="relative z-10 flex-1 flex flex-col px-5 pt-4 pb-5 overflow-hidden">
                <div className="flex items-center gap-3 mb-6">
                    <div className="h-4 w-[3px] bg-j-cyan rounded-full shadow-[0_0_10px_rgba(0,229,255,0.5)]"></div>
                    <div className="flex-1 flex justify-between items-center">
                        <h2 className="text-[13px] font-black tracking-[0.15em] text-j-cyan uppercase drop-shadow-[0_0_8px_rgba(0,229,255,0.3)]">
                            Today Headlines
                        </h2>
                        <div className="flex items-center gap-2.5 text-white/30">
                            <RefreshCw size={12} className="cursor-pointer hover:text-j-cyan transition-colors" />
                            <Map size={12} className="cursor-pointer hover:text-j-cyan transition-colors" />
                            <Sliders size={12} className="cursor-pointer hover:text-j-cyan transition-colors" />
                        </div>
                    </div>
                </div>
                
                <div className="flex-1 overflow-y-auto pr-1 flex flex-col gap-4 relative no-scrollbar">
                    {newsData && newsData.length > 0 ? (
                        newsData.map((news, idx) => (
                            <div key={idx} className="flex flex-col gap-1.5 pl-3 border-l border-j-cyan/20 hover:border-j-cyan/60 relative group cursor-default transition-all">
                                <h3 className="text-white/90 text-[10px] font-mono font-bold tracking-wider uppercase leading-tight group-hover:text-j-cyan transition-colors">
                                    {news.title}
                                </h3>
                                <p className="text-[11px] leading-relaxed text-white/30 w-full text-justify font-sans group-hover:text-white/50 transition-colors">
                                    {news.description}
                                </p>
                            </div>
                        ))
                    ) : (
                        <NewsSkeleton />
                    )}
                </div>
            </div>
        </div>
    );
};

export default LeftSidebar;
