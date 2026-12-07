import React, { useEffect, useRef, useState, useCallback } from 'react';
import { X, Minus, Maximize2, Minimize2, Play } from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}

interface YouTubePlayerProps {
    videoId: string | null;
    onClose: () => void;
}

const YouTubePlayer: React.FC<YouTubePlayerProps> = ({ videoId, onClose }) => {
    const iframeRef = useRef<HTMLIFrameElement>(null);
    
    // Native Window Routing: Check if we are in a standalone window
    const urlParams = new URLSearchParams(window.location.search);
    const isNativeWindow = urlParams.get('mode') === 'player';

    useEffect(() => {
        if (videoId && iframeRef.current) {
            iframeRef.current.focus();
        }
    }, [videoId]);

    if (!videoId) return null;

    const handleClose = () => {
        if (isNativeWindow) {
            (window as any).electronAPI.invoke('close-window');
        } else {
            onClose();
        }
    };

    return (
        <div 
            className={cn(
                "h-screen w-screen flex flex-col bg-j-panel/90 backdrop-blur-2xl border shadow-2xl overflow-hidden",
                "border-j-cyan/20 ring-1 ring-white/5",
                isNativeWindow ? "rounded-none" : "rounded-2xl"
            )}
        >
            {/* Drag Handle / Header */}
            <div 
                style={{ WebkitAppRegion: 'drag' } as any}
                className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-j-panel to-j-surface border-b border-white/5 cursor-move"
            >
                <div className="flex items-center gap-3">
                    <div className="flex gap-1.5 items-center no-drag" style={{ WebkitAppRegion: 'no-drag' } as any}>
                        <div className="w-2.5 h-2.5 rounded-full bg-j-crimson shadow-[0_0_8px_rgba(255,46,46,0.4)]" />
                        <div className="w-2.5 h-2.5 rounded-full bg-j-amber shadow-[0_0_8px_rgba(255,199,0,0.4)]" />
                        <div className="w-2.5 h-2.5 rounded-full bg-j-hologram shadow-[0_0_8px_rgba(0,255,163,0.4)]" />
                    </div>
                    <div className="h-4 w-px bg-white/10 mx-1" />
                    <span className="text-xs font-bold text-j-text-primary tracking-widest uppercase flex items-center gap-2">
                       <Play size={12} className="text-j-cyan fill-j-cyan" />
                       Cortexa Neural Player
                    </span>
                </div>

                <div className="flex items-center gap-1 no-drag" style={{ WebkitAppRegion: 'no-drag' } as any}>
                    {/* Native window typically handles minimize/maximize via OS, but we keep custom look for consistency */}
                    <div className="w-px h-4 bg-white/10 mx-1" />

                    <button
                        onClick={handleClose}
                        className="p-1.5 hover:bg-j-crimson/10 rounded-md text-j-text-secondary hover:text-j-crimson transition-colors"
                        title="Close"
                    >
                        <X size={18} />
                    </button>
                </div>
            </div>

            {/* Video Area */}
            <div className="relative w-full bg-j-void flex-1">
                <div className="absolute inset-0 bg-j-cyan/5 blur-3xl rounded-full" />
                <iframe
                    ref={iframeRef}
                    className="relative z-10 w-full h-full border-0 select-none shadow-[0_0_50px_rgba(0,0,0,0.8)]"
                    src={`https://www.youtube.com/embed/${videoId}?autoplay=1&rel=0&modestbranding=1&enablejsapi=1`}
                    title="YouTube video player"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                />
            </div>

            {/* Footer Info */}
            <div className="px-4 py-2 bg-j-panel/90 backdrop-blur-sm flex items-center justify-between border-t border-white/5">
                <div className="flex items-center gap-4 text-[10px] text-j-text-secondary font-medium">
                    <span className="flex items-center gap-1 uppercase tracking-tighter">
                        <span className="w-1.5 h-1.5 rounded-full bg-j-cyan animate-pulse shadow-[0_0_5px_#00E5FF]" />
                        Independent Link Active
                    </span>
                    <span className="opacity-40 select-none">•</span>
                    <span className="uppercase tracking-tighter">4K Engine</span>
                </div>
                <div className="flex items-center gap-2">
                     <div className="w-32 h-1 bg-white/5 rounded-full overflow-hidden">
                        <div className="w-1/2 h-full bg-gradient-to-r from-j-cyan to-j-blue rounded-full" />
                     </div>
                </div>
            </div>
        </div>
    );
};

export default YouTubePlayer;
