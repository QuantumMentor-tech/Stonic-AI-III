import React from 'react';
import DotGlobe from '../DotGlobe';
import { ConnectionStatus } from '../../types';
import { Mic, MicOff } from 'lucide-react';

interface AIGlobePortalProps {
    status: ConnectionStatus;
    isAISpeaking: boolean;
    analyser: any;
    micAnalyser: any;
    handleStartStop: () => void;
    portalRef: React.RefObject<HTMLDivElement | null>;
    windowWidth: number;
    isMicMuted?: boolean;
    toggleMic?: () => void;
}

const AIGlobePortal: React.FC<AIGlobePortalProps> = ({
    status,
    isAISpeaking,
    analyser,
    micAnalyser,
    handleStartStop,
    portalRef,
    windowWidth,
    isMicMuted = false,
    toggleMic
}) => {
    return (
        <div className={`flex flex-col items-center justify-center z-10 w-[400px] h-[400px]`} ref={portalRef}>
            <div className="w-full h-full rounded-[2.5rem] border border-[rgba(0,229,255,0.12)] bg-[#0b141b] shadow-[0_4px_60px_rgba(0,0,0,0.6),0_0_30px_rgba(0,229,255,0.05)] relative flex flex-col items-center justify-center p-5 overflow-hidden gap-2">

                {/* Connection indicator dot on the left side */}
                <span className="absolute left-5 top-1/2 -translate-y-1/2 w-[4px] h-[4px] rounded-full bg-[#60a5fa]" style={{ boxShadow: '0 0 10px 1px rgba(59, 130, 246, 0.8)' }} />

                {/* Main Animated Globe Container */}
                <div className="relative flex-none w-full flex items-center justify-center pointer-events-none mt-1">
                    <DotGlobe
                        isSpeaking={isAISpeaking}
                        isConnected={status === ConnectionStatus.CONNECTED}
                        isConnecting={status === ConnectionStatus.CONNECTING}
                        analyser={analyser}
                        micAnalyser={micAnalyser}
                        size={250}
                    />
                </div>

                {/* Bottom UI Container */}
                <div className="flex flex-col items-center gap-3 w-full shrink-0 z-20 mt-1">
                    
                    {/* Status Text Component */}
                    <div className="flex items-center gap-3">
                         <div className={`w-1 h-1 rounded-full ${status === ConnectionStatus.CONNECTED ? 'bg-[#00E5FF] shadow-[0_0_8px_#00E5FF] animate-pulse' : 'bg-white/20'}`}></div>
                         <span className={`text-[9px] font-black tracking-[0.4em] uppercase
                             ${status === ConnectionStatus.CONNECTED ? 'text-[#00E5FF] text-glow' : status === ConnectionStatus.CONNECTING ? 'text-[#FFC700]' : 'text-[#4B636B]'}
                         `}>
                             {status === ConnectionStatus.CONNECTED ? 'System Active' : status === ConnectionStatus.CONNECTING ? 'Calibrating...' : 'System Standby'}
                         </span>
                         <div className={`w-1 h-1 rounded-full ${status === ConnectionStatus.CONNECTED ? 'bg-[#00E5FF] shadow-[0_0_8px_#00E5FF] animate-pulse' : 'bg-white/20'}`}></div>
                    </div>

                    {/* Controls Container */}
                    <div className="relative flex items-center justify-center w-[290px] h-12 mt-2">
                        
                        {/* Main Button */}
                        <button
                            onClick={handleStartStop}
                            className={`w-[190px] h-[34px] rounded-full border text-[10px] font-black transition-all duration-300 uppercase tracking-[0.3em] flex items-center justify-center
                                ${status === ConnectionStatus.CONNECTED
                                    ? 'border-red-500/40 text-red-500 bg-red-500/10 shadow-[0_0_15px_rgba(239,68,68,0.15)] hover:bg-red-500/20 hover:border-red-500 hover:shadow-[0_0_20px_rgba(239,68,68,0.3)]'
                                    : 'border-j-cyan/30 text-j-cyan bg-j-cyan/5 shadow-[0_0_15px_rgba(0,229,255,0.05)] hover:bg-j-cyan/15 hover:border-j-cyan hover:text-[#fff] hover:shadow-[0_0_20px_rgba(0,229,255,0.2)]'
                                }
                            `}
                        >
                            {status === ConnectionStatus.CONNECTED ? 'Terminate' : 'Start AI'}
                        </button>
                        
                        {/* Mic Toggle Button */}
                        <div className={`absolute right-0 flex items-center transition-all duration-500 ${status === ConnectionStatus.CONNECTED ? 'opacity-100 scale-100' : 'opacity-0 scale-90 pointer-events-none'}`}>
                            {toggleMic && (
                                <button
                                    onClick={(e) => { e.stopPropagation(); toggleMic(); }}
                                    className={`w-[42px] h-[42px] flex items-center justify-center rounded-full border transition-all duration-300 shadow-xl
                                        ${isMicMuted 
                                            ? 'bg-red-500/10 text-red-500 border-red-500/40 hover:bg-red-500/20 hover:border-red-500 hover:shadow-[0_0_15px_rgba(239,68,68,0.2)]' 
                                            : 'bg-[#0b141b] text-j-cyan border-j-cyan/30 hover:bg-j-cyan/20 hover:border-j-cyan hover:shadow-[0_0_15px_rgba(0,229,255,0.2)]'
                                        }`}
                                    title={isMicMuted ? "Unmute Microphone" : "Mute Microphone"}
                                >
                                    {isMicMuted ? <MicOff size={18} /> : <Mic size={18} />}
                                </button>
                            )}
                        </div>
                    </div>

                </div>
            </div>
        </div>
    );
};

export default AIGlobePortal;
