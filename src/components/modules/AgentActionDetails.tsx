import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Sparkles, AlertCircle, Terminal } from 'lucide-react';
import { ToolTrace } from '../../types';

interface AgentActionDetailsProps {
    trace: ToolTrace;
    toolCall?: any;
    className?: string;
}

const AgentActionDetails: React.FC<AgentActionDetailsProps> = ({ trace, toolCall, className = '' }) => {
    const [isExpanded, setIsExpanded] = useState(false);

    // Format the arguments object purely for display if it exists
    const formatArgs = (args: any) => {
        if (!args) return null;
        try {
            // Keep formatting clean but readable
            return JSON.stringify(args, null, 2);
        } catch (e) {
            return String(args);
        }
    };

    const argsText = formatArgs(toolCall?.function?.arguments || toolCall?.args);

    // Aesthetics mapping based on success/failure
    const isSuccess = trace.success;

    // Gradient and border theming
    const baseBorderColor = isSuccess ? 'border-j-cyan/20' : 'border-red-500/20';
    const baseBgColor = isSuccess ? 'bg-j-cyan/5' : 'bg-red-500/5';
    const hoverBgColor = isSuccess ? 'hover:bg-j-cyan/10' : 'hover:bg-red-500/10';
    const iconColor = isSuccess ? 'text-j-cyan' : 'text-red-400';

    return (
        <div className={`flex flex-col w-full max-w-full rounded-xl overflow-hidden border ${baseBorderColor} bg-[#0e1216] shadow-sm mb-2 transition-all duration-300 ${className}`}>
            {/* Header (Always Visible) */}
            <div
                onClick={() => setIsExpanded(!isExpanded)}
                className={`flex items-center justify-between px-3 py-2 cursor-pointer transition-colors ${hoverBgColor} select-none overflow-hidden`}
            >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 border ${baseBorderColor} ${baseBgColor}`}>
                        {isSuccess ? <Sparkles size={13} className={iconColor} /> : <AlertCircle size={13} className={iconColor} />}
                    </div>

                    <div className="flex items-center gap-2 text-[12px] font-medium min-w-0 truncate">
                        <span className="text-white/40 whitespace-nowrap hidden sm:inline-block">Module:</span>
                        <span className="text-white/85 font-mono tracking-wider bg-white/[0.04] px-1.5 py-0.5 rounded border border-white/[0.04]">
                            {trace.name || 'Unknown Tool'}
                        </span>

                        {!isSuccess && (
                            <span className="text-red-400 text-[10px] uppercase font-bold tracking-widest bg-red-500/10 px-1.5 py-0.5 rounded-[4px] ml-1">
                                Failed
                            </span>
                        )}
                    </div>
                </div>

                <div className="flex items-center gap-3 shrink-0 pl-2">
                    <div className="flex items-center gap-1.5 opacity-60">
                        <Terminal size={12} className="text-white/40 hidden sm:block" />
                        <span className="text-white/40 text-[10px] font-mono whitespace-nowrap">{(trace.durationMs / 1000).toFixed(1)}s</span>
                    </div>

                    <div className="w-5 h-5 flex items-center justify-center rounded hover:bg-white/5 transition-colors text-white/40">
                        {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                    </div>
                </div>
            </div>

            {/* Collapsible Body (Logs & Payload) */}
            <div
                className={`grid transition - [grid - template - rows, opacity, padding, border] duration - 300 ease -in -out ${isExpanded ? 'grid-rows-[1fr] opacity-100 border-t' : 'grid-rows-[0fr] opacity-0 border-t-0'} `}
                style={{
                    borderColor: isSuccess ? 'rgba(0, 229, 255, 0.1)' : 'rgba(239, 68, 68, 0.1)'
                }}
            >
                <div className="overflow-hidden">
                    <div className="p-3 pb-4 space-y-4 bg-black/40">

                        {/* Input Arguments payload section */}
                        {argsText && argsText !== '{}' && (
                            <div className="space-y-1.5 animate-in fade-in duration-500 slide-in-from-top-2">
                                <span className="text-[10px] font-bold uppercase tracking-[0.15em] text-white/30 ml-1">Input Payload</span>
                                <div className="bg-[#0a0d10] rounded-lg p-2.5 border border-white/5 overflow-x-auto custom-scrollbar">
                                    <pre className="text-[11px] font-mono text-white/60 leading-relaxed max-h-[150px] overflow-y-auto whitespace-pre-wrap break-all custom-scrollbar">
                                        {argsText}
                                    </pre>
                                </div>
                            </div>
                        )}

                        {/* Outcome/Verbose Log section */}
                        {trace.outcome && (
                            <div className="space-y-1.5 animate-in fade-in duration-500 slide-in-from-top-3">
                                <span className={`text - [10px] font - bold uppercase tracking - [0.15em] ml - 1 ${isSuccess ? 'text-j-cyan/40' : 'text-red-400/60'} `}>
                                    {isSuccess ? 'Response Output' : 'Error Log'}
                                </span>
                                <div className={`rounded - lg p - 2.5 border overflow - x - auto custom - scrollbar ${isSuccess ? 'bg-j-cyan/[0.02] border-j-cyan/10' : 'bg-red-500/[0.02] border-red-500/10'} `}>
                                    <pre className={`text - [11px] font - mono leading - relaxed max - h - [250px] overflow - y - auto whitespace - pre - wrap break-all custom - scrollbar ${isSuccess ? 'text-white/70' : 'text-red-300/80'} `}>
                                        {trace.outcome}
                                    </pre>
                                </div>
                            </div>
                        )}

                    </div>
                </div>
            </div>
        </div>
    );
};

export default AgentActionDetails;
