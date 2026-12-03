import React from 'react';

interface BackgroundAgentsIndicatorProps {
    count: number;
}

const BackgroundAgentsIndicator: React.FC<BackgroundAgentsIndicatorProps> = ({ count }) => {
    if (count <= 0) return null;

    const label = count === 1 ? '1 task in background' : `${count} agents working...`;

    return (
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1.5 text-[10px] font-semibold tracking-[0.18em] uppercase text-emerald-200 shadow-[0_0_30px_rgba(16,185,129,0.08)] backdrop-blur-xl">
            <span className="relative flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-300/60"></span>
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-300"></span>
            </span>
            <span className="whitespace-nowrap">{label}</span>
        </div>
    );
};

export default BackgroundAgentsIndicator;
