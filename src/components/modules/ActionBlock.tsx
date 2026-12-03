import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Sparkles, AlertCircle, Terminal, Loader2 } from 'lucide-react';
import { ToolTrace } from '../../types';

interface ActionBlockProps {
    toolName: string;
    toolArgs?: any;
    toolTrace?: ToolTrace;
    isActive?: boolean;
}

const ActionBlock: React.FC<ActionBlockProps> = ({
    toolName,
    toolArgs,
    toolTrace,
    isActive = false
}) => {
    const [isExpanded, setIsExpanded] = useState(false);

    const isSuccess = toolTrace?.success ?? true;
    const isComplete = !!toolTrace;

    const borderColor = isActive
        ? 'border-amber-500/30'
        : isComplete
            ? isSuccess ? 'border-j-cyan/20' : 'border-red-500/20'
            : 'border-white/10';

    const iconColor = isActive
        ? 'text-amber-400'
        : isComplete
            ? isSuccess ? 'text-j-cyan' : 'text-red-400'
            : 'text-white/30';

    const formatArgs = (args: any) => {
        if (!args) return null;
        try {
            return JSON.stringify(args, null, 2);
        } catch {
            return String(args);
        }
    };

    const argsText = formatArgs(toolArgs);

    return (
        <div className={`w-full rounded-xl border ${borderColor} bg-[#0e1216] overflow-hidden transition-all duration-300`}>
            {/* Header */}
            <div
                onClick={() => isComplete && setIsExpanded(!isExpanded)}
                className={`flex items-center justify-between px-3 py-2 ${isComplete ? 'cursor-pointer hover:bg-white/[0.02]' : ''} select-none transition-colors`}
            >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    {/* Status icon */}
                    <div className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${isActive ? 'bg-amber-500/10' : isSuccess ? 'bg-j-cyan/5' : 'bg-red-500/5'}`}>
                        {isActive ? (
                            <Loader2 size={11} className="text-amber-400 animate-spin" />
                        ) : isSuccess ? (
                            <Sparkles size={11} className={iconColor} />
                        ) : (
                            <AlertCircle size={11} className={iconColor} />
                        )}
                    </div>

                    {/* Tool name */}
                    <span className="text-[11.5px] text-white/80 font-mono tracking-wider bg-white/[0.03] px-1.5 py-0.5 rounded truncate">
                        {toolName || 'Processing...'}
                    </span>

                    {/* Status badge */}
                    {isActive && (
                        <span className="text-[9px] font-bold text-amber-400/70 uppercase tracking-widest bg-amber-500/10 px-1.5 py-0.5 rounded ml-1">
                            Running
                        </span>
                    )}
                    {isComplete && !isSuccess && (
                        <span className="text-[9px] font-bold text-red-400 uppercase tracking-widest bg-red-500/10 px-1.5 py-0.5 rounded ml-1">
                            Failed
                        </span>
                    )}
                </div>

                <div className="flex items-center gap-2 shrink-0 pl-2">
                    {isComplete && toolTrace && (
                        <span className="text-white/25 text-[10px] font-mono">{(toolTrace.durationMs / 1000).toFixed(1)}s</span>
                    )}
                    {isComplete && (
                        <div className="text-white/20 hover:text-white/40 transition-colors">
                            {isExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                        </div>
                    )}
                </div>
            </div>

            {/* Expandable Details */}
            {isExpanded && isComplete && (
                <div className="border-t border-white/5 p-3 bg-black/30 space-y-3 animate-in fade-in duration-200">
                    {argsText && argsText !== '{}' && (
                        <div className="space-y-1">
                            <span className="text-[9px] font-bold uppercase tracking-[0.15em] text-white/25">Input</span>
                            <pre className="text-[10.5px] font-mono text-white/40 leading-relaxed bg-[#0a0d10] rounded-lg p-2 border border-white/5 max-h-[120px] overflow-y-auto whitespace-pre-wrap break-all no-scrollbar">
                                {argsText}
                            </pre>
                        </div>
                    )}
                    {toolTrace?.outcome && (
                        <div className="space-y-1">
                            <span className={`text-[9px] font-bold uppercase tracking-[0.15em] ${isSuccess ? 'text-j-cyan/30' : 'text-red-400/40'}`}>
                                {isSuccess ? 'Output' : 'Error'}
                            </span>
                            <pre className={`text-[10.5px] font-mono leading-relaxed rounded-lg p-2 border max-h-[180px] overflow-y-auto whitespace-pre-wrap break-all no-scrollbar ${isSuccess ? 'text-white/50 bg-j-cyan/[0.02] border-j-cyan/10' : 'text-red-300/60 bg-red-500/[0.02] border-red-500/10'}`}>
                                {toolTrace.outcome}
                            </pre>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

export default ActionBlock;
