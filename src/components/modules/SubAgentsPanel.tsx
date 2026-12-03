import React from 'react';
import { X, Bot, Cpu, Activity, Clock } from 'lucide-react';
import { ActiveBackgroundRun } from '../../lib/background-agent-gateway';

interface SubAgentsPanelProps {
    runs: ActiveBackgroundRun[];
    onStopRun?: (runId: string) => void;
}

const formatDuration = (startedAt: number) => {
    const seconds = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
    if (seconds < 60) return `${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ${seconds % 60}s`;
    const hours = Math.floor(minutes / 60);
    return `${hours}h ${minutes % 60}m`;
};

const SubAgentsPanel: React.FC<SubAgentsPanelProps> = ({ runs, onStopRun }) => {
    const visibleRuns = [...runs].sort((a, b) => b.startedAt - a.startedAt);
    const runningCount = visibleRuns.filter(r => r.status === 'running').length;

    return (
        <div className="flex-1 flex flex-col relative overflow-hidden border border-[rgba(0,229,255,0.12)] bg-[#0b141b] rounded-[2rem] lg:rounded-[2.5rem] shadow-[0_0_40px_rgba(0,229,255,0.06),inset_0_1px_0_rgba(0,229,255,0.05)] group transition-all duration-300 hover:border-[rgba(0,229,255,0.20)]">
            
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

            {/* Header */}
            <div className="flex-none flex items-center justify-between px-5 pt-4 pb-2 relative z-20 shrink-0 border-b border-white/[0.04]">
                <div className="flex items-center gap-2.5">
                    <div className="flex items-center gap-1.5 px-2 py-1 bg-[#00e5ff]/5 border border-[#00e5ff]/10 rounded-lg">
                        <div className={`w-1.5 h-1.5 rounded-full ${runningCount > 0 ? 'bg-[#00e5ff] animate-ping' : 'bg-white/20'}`} />
                        <span className="text-[9px] font-mono text-[#00e5ff]/70 font-bold tracking-[0.2em] uppercase">Sub Agents</span>
                    </div>
                    {runningCount > 0 && (
                        <span className="text-[9px] font-mono text-[#00e5ff]/50 border border-[#00e5ff]/20 px-1.5 py-0.5 rounded-md">
                            {runningCount} active
                        </span>
                    )}
                </div>
                <Cpu size={13} className="text-white/15" />
            </div>

            {/* Agent List */}
            <div className="flex-1 overflow-y-auto flex flex-col gap-3 relative z-10 px-5 pt-4 pb-2
                [&::-webkit-scrollbar]:w-[3px]
                [&::-webkit-scrollbar-track]:bg-transparent
                [&::-webkit-scrollbar-thumb]:bg-white/10
                [&::-webkit-scrollbar-thumb]:rounded-full
                hover:[&::-webkit-scrollbar-thumb]:bg-white/20">

                {/* Empty State */}
                {visibleRuns.length === 0 && (
                    <div className="flex-1 flex flex-col items-center justify-center gap-4 py-8 select-none">
                        <div className="relative">
                            <div className="w-14 h-14 rounded-2xl border border-white/[0.05] bg-white/[0.02] flex items-center justify-center">
                                <Bot size={22} className="text-white/10" />
                            </div>
                            {/* Pulsing ring */}
                            <div className="absolute -inset-2 border border-[#00e5ff]/10 rounded-[1.2rem] animate-ping opacity-30" />
                        </div>
                        <div className="text-center">
                            <p className="text-[11px] font-mono text-white/20 uppercase tracking-[0.3em] font-bold">Standby</p>
                            <p className="text-[10px] text-white/10 mt-1">No agents deployed</p>
                        </div>
                    </div>
                )}

                {/* Agent Cards */}
                {visibleRuns.map((run, index) => {
                    const isRunning = run.status === 'running';
                    const isFailed = run.status === 'failed' || run.status === 'cancelled';
                    const isCompleted = run.status === 'completed';

                    const currentAction = run.latestProgress?.summary
                        || (run.recentEvents && run.recentEvents.length > 0
                            ? run.recentEvents[run.recentEvents.length - 1].summary
                            : null)
                        || run.summary
                        || (isRunning ? 'Initializing...' : isCompleted ? 'Task complete.' : 'Stopped.');

                    const toolDetail = run.latestProgress?.detail
                        || (run.recentEvents && run.recentEvents.length > 0
                            ? run.recentEvents[run.recentEvents.length - 1].detail
                            : null);

                    const taskLabel = run.originalTask || run.taskContext || run.taskLabel || 'Processing task...';

                    return (
                        <div key={run.runId} className="relative">
                            {/* Connector line between cards */}
                            {index < visibleRuns.length - 1 && (
                                <div className="absolute left-[22px] -bottom-3 w-px h-3 bg-gradient-to-b from-[#00e5ff]/20 to-transparent z-0" />
                            )}

                            <div className={`
                                relative flex gap-3 rounded-2xl border p-3.5 transition-all duration-500
                                ${isRunning
                                    ? 'border-[#00e5ff]/15 bg-[#0d1820]/80 hover:border-[#00e5ff]/25 hover:bg-[#0f1e2b]/90'
                                    : isFailed
                                        ? 'border-red-500/10 bg-[#120e0e]/60'
                                        : 'border-white/[0.05] bg-white/[0.01] opacity-60'
                                }
                            `}>
                                {/* Running scan line */}
                                {isRunning && (
                                    <div className="absolute inset-0 rounded-2xl overflow-hidden pointer-events-none">
                                        <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-[#00e5ff]/30 to-transparent"
                                            style={{ animation: 'slide-down 2s linear infinite' }} />
                                    </div>
                                )}

                                {/* Status dot */}
                                <div className="absolute top-3 left-3 z-10">
                                    {isRunning ? (
                                        <div className="relative w-1.5 h-1.5">
                                            <div className="absolute inset-0 bg-emerald-400 rounded-full animate-ping opacity-40" />
                                            <div className="w-full h-full bg-emerald-400 rounded-full shadow-[0_0_6px_rgba(52,211,153,0.8)]" />
                                        </div>
                                    ) : isFailed ? (
                                        <div className="w-1.5 h-1.5 bg-red-400/70 rounded-full shadow-[0_0_6px_rgba(248,113,113,0.5)]" />
                                    ) : (
                                        <div className="w-1.5 h-1.5 bg-white/15 rounded-full" />
                                    )}
                                </div>

                                {/* Avatar */}
                                <div className={`
                                    shrink-0 mt-2 w-10 h-10 rounded-xl flex items-center justify-center border transition-all duration-700
                                    ${isRunning
                                        ? 'bg-[#00e5ff]/[0.06] border-[#00e5ff]/20 shadow-[0_0_12px_rgba(0,229,255,0.08)]'
                                        : 'bg-white/[0.02] border-white/[0.05]'
                                    }
                                `}>
                                    <Bot size={16} className={isRunning ? 'text-[#00e5ff]/70' : 'text-white/20'} />
                                </div>

                                {/* Content */}
                                <div className="flex-1 min-w-0 flex flex-col gap-1.5">

                                    {/* Task description */}
                                    <p className={`text-[12px] font-medium leading-snug line-clamp-2 ${isRunning ? 'text-white/85' : 'text-white/35'}`}>
                                        {taskLabel}
                                    </p>

                                    {/* Current action */}
                                    <div className="flex items-center gap-2">
                                        <Activity size={9} className={isRunning ? 'text-[#00e5ff]/60 shrink-0' : 'text-white/15 shrink-0'} />
                                        <span className={`text-[10px] leading-tight truncate ${isRunning ? 'text-white/55' : 'text-white/20'}`}>
                                            {currentAction}
                                        </span>
                                    </div>

                                    {/* Tool badge + Duration */}
                                    <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                                        {toolDetail && isRunning && (
                                            <span className="text-[9px] font-mono px-2 py-0.5 rounded-md bg-[#00e5ff]/[0.06] border border-[#00e5ff]/15 text-[#00e5ff]/60 truncate max-w-[140px]">
                                                {toolDetail}
                                            </span>
                                        )}
                                        {isFailed && (
                                            <span className="text-[9px] font-mono px-2 py-0.5 rounded-md bg-red-500/[0.08] border border-red-500/15 text-red-400/60">
                                                {run.status}
                                            </span>
                                        )}
                                        <div className="flex items-center gap-1 ml-auto shrink-0">
                                            <Clock size={8} className="text-white/20" />
                                            <span className="text-[9px] font-mono text-white/25">
                                                {formatDuration(run.startedAt)}
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                {/* Stop button */}
                                {(isRunning || isFailed) && (
                                    <button
                                        onClick={() => onStopRun?.(run.runId)}
                                        title="Terminate"
                                        className="shrink-0 self-start mt-1 p-1.5 rounded-xl text-white/15 hover:text-white/70 hover:bg-white/[0.05] border border-transparent hover:border-white/10 transition-all duration-300 group/btn"
                                    >
                                        <X size={12} className="group-hover/btn:rotate-90 transition-transform duration-300" />
                                    </button>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Scan line animation keyframe */}
            <style>{`
                @keyframes slide-down {
                    0% { transform: translateY(-100%); opacity: 0; }
                    10% { opacity: 1; }
                    90% { opacity: 1; }
                    100% { transform: translateY(3000%); opacity: 0; }
                }
            `}</style>
        </div>
    );
};

export default SubAgentsPanel;
