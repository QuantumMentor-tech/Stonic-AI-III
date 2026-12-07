import React, { useEffect, useRef } from 'react';
import { Terminal, Cpu, Info, CheckCircle, AlertTriangle, XCircle, Code, Activity, Sparkles } from 'lucide-react';
import { SystemLog } from '../types/gemini-live';

interface LogTerminalProps {
    logs: SystemLog[];
    className?: string;
}

const LogTerminal: React.FC<LogTerminalProps> = ({ logs, className = '' }) => {
    const scrollRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (scrollRef.current) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        }
    }, [logs]);

    const getLogIcon = (type: SystemLog['type'], message: string) => {
        switch (type) {
            case 'success': return <CheckCircle size={12} className="text-green-400" />;
            case 'error': return <XCircle size={12} className="text-red-400" />;
            case 'warning': return <AlertTriangle size={12} className="text-amber-400" />;
            case 'tool': return <Code size={12} className="text-cyan-400" />;
            default: return <Info size={12} className="text-blue-400" />;
        }
    };

    const getLogColor = (type: SystemLog['type'], message: string) => {
        if (message.includes('CORTEXA SYSTEM')) return 'text-cyan-400 font-bold';
        if (message.includes('Task Finished')) return 'text-green-400 font-bold';

        switch (type) {
            case 'success': return 'text-green-400/90';
            case 'error': return 'text-red-400/90';
            case 'warning': return 'text-amber-400/90';
            case 'tool': return 'text-cyan-400/90';
            default: return 'text-white/60';
        }
    };

    const getRowBg = (message: string) => {
        if (message.includes('CORTEXA SYSTEM')) return 'bg-cyan-400/[0.03] border-y border-cyan-400/5 my-2';
        return '';
    };

    return (
        <div className={`flex flex-col h-full bg-[#0a0d10] rounded-2xl overflow-hidden font-mono text-[11px] border border-white/5 relative group shadow-2xl ${className}`}>

            {/* Header */}
            <div className="px-5 py-3 border-b border-white/5 bg-white/[0.02] flex items-center justify-between shrink-0 relative z-10">
                <div className="flex items-center gap-3">
                    <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.5)] animate-pulse"></div>
                    <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-white/60">Core_Log_Stream</span>
                </div>
            </div>

            <div className="flex-1 overflow-y-auto p-0 space-y-0 no-scrollbar scroll-smooth relative z-10" ref={scrollRef}>
                {logs.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center opacity-30 gap-6">
                        <div className="w-16 h-16 border border-j-cyan/20 rounded-2xl flex items-center justify-center animate-pulse rotate-45">
                            <Terminal size={24} className="text-j-cyan -rotate-45" />
                        </div>
                        <div className="flex flex-col items-center gap-2">
                            <span className="uppercase tracking-[0.4em] text-[10px] font-bold text-j-cyan">Awaiting_Neural_Signals</span>
                            <div className="flex gap-1">
                                {[0, 1, 2].map(i => (
                                    <div key={i} className="w-1 h-1 bg-j-cyan/40 rounded-full animate-bounce" style={{ animationDelay: `${i * 150}ms` }} />
                                ))}
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="py-4">
                        {logs.map((log) => (
                            <div key={log.id} className={`group/log px-6 py-2 transition-all duration-300 hover:bg-white/[0.03] relative border-l-2 border-transparent hover:border-j-cyan/30 ${getRowBg(log.message)}`}>
                                <div className="flex items-start gap-5">
                                    <span className="text-white/20 shrink-0 font-mono text-[9px] mt-1 tabular-nums">
                                        {new Date(log.timestamp).toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                                    </span>

                                    <div className="flex items-center gap-2 shrink-0 min-w-[70px] mt-1">
                                        {getLogIcon(log.type, log.message)}
                                        <span className={`uppercase font-black text-[8px] tracking-[0.2em] opacity-60`}>
                                            {log.type}
                                        </span>
                                    </div>

                                    <div className="flex-1">
                                        <div className={`leading-relaxed break-words font-medium tracking-tight text-[11px] ${getLogColor(log.type, log.message)}`}>
                                            {log.message}
                                        </div>

                                        {log.details && (
                                            <div className="mt-3 p-4 bg-black/40 rounded-2xl border border-white/5 text-[9px] overflow-x-auto shadow-inner group-hover/log:border-white/10 transition-colors">
                                                <div className="flex items-center gap-2 mb-2 opacity-30">
                                                    <span className="w-1 h-1 bg-white rounded-full"></span>
                                                    <span className="uppercase tracking-widest font-bold text-[8px]">Metadata_Dump</span>
                                                </div>
                                                <pre className="whitespace-pre-wrap text-j-cyan/70 font-mono leading-tight">
                                                    {typeof log.details === 'string' ? log.details : JSON.stringify(log.details, null, 2)}
                                                </pre>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* Tiny side glow on hover */}
                                <div className="absolute right-0 top-0 bottom-0 w-[40px] bg-gradient-to-l from-j-cyan/[0.02] to-transparent opacity-0 group-hover/log:opacity-100 transition-opacity"></div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Footer */}
            <div className="px-5 py-3 bg-black/40 border-t border-white/5 flex items-center justify-between shrink-0 relative z-30">
                <div className="flex items-center gap-4">
                    <div className="flex gap-1.5 items-center">
                        <div className="w-1 h-1 bg-cyan-400 rounded-full animate-pulse"></div>
                    </div>
                    <div className="flex flex-col">
                        <span className="text-[10px] font-black uppercase tracking-[0.3em] text-white/80">CORTEXA SYSTEM</span>
                        <span className="text-[8px] font-bold text-white/20 uppercase tracking-widest">Awaiting Command...</span>
                    </div>
                </div>

                <div className="flex items-center gap-3">
                    <div className="text-[9px] font-black font-mono text-cyan-400/60 uppercase tracking-tighter">
                        {logs.length} EVENTS
                    </div>
                </div>
            </div>
        </div>
    );
};

export default LogTerminal;
