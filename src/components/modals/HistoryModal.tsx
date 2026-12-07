
import React from 'react';
import { History, X, Trash2 } from 'lucide-react';
import { useAudio } from '../../hooks/useAudio';

interface HistoryModalProps {
    isOpen: boolean;
    onClose: () => void;
    voiceHistory: any[];
    handleDeleteHistoryItem: (timestamp: number) => void;
    handleClearHistory: () => void;
}

const HistoryModal: React.FC<HistoryModalProps> = ({
    isOpen,
    onClose,
    voiceHistory,
    handleDeleteHistoryItem,
    handleClearHistory
}) => {
    const { playClick } = useAudio();
    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-300">
            <div className="absolute inset-0" onClick={onClose} />

            <div className="w-full max-w-xl bg-[#0c0d10] border border-white/5 rounded-2xl shadow-[0_32px_64px_-12px_rgba(0,0,0,1)] overflow-hidden relative z-10 animate-in zoom-in-95 duration-300 flex flex-col max-h-[80vh]">
                <div className="p-10 flex flex-col flex-1 overflow-hidden">

                    <div className="flex justify-between items-center mb-10">
                        <div className="flex items-center gap-3">
                            <History size={20} className="text-white/60" />
                            <div>
                                <h2 className="text-lg font-bold text-white tracking-tight leading-none">Conversation History</h2>
                                <p className="text-[10px] text-white/20 uppercase tracking-[0.2em] font-black mt-1">Recent Interactions</p>
                            </div>
                        </div>
                        <button onClick={onClose} className="p-2 hover:bg-white/5 rounded-lg text-white/40 hover:text-white transition-all">
                            <X size={20} />
                        </button>
                    </div>

                    <div className="flex-1 overflow-y-auto no-scrollbar space-y-2 pr-1">
                        {voiceHistory && voiceHistory.length > 0 ? (
                            voiceHistory.map((msg: any) => (
                                <div key={msg.timestamp} className="group p-4 rounded-xl bg-white/[0.03] border border-white/5 hover:border-white/10 transition-all">
                                    <div className="flex justify-between items-start gap-4">
                                        <div className="flex-1">
                                            <p className={`text-[9px] font-black uppercase tracking-widest mb-1 ${msg.role === 'user' ? 'text-j-cyan' : 'text-violet-400'}`}>
                                                {msg.role === 'user' ? 'YOU' : 'CORTEXA'}
                                            </p>
                                            <p className="text-[11px] font-medium text-white/60 leading-relaxed italic line-clamp-2">
                                                "{msg.text || (msg.parts && msg.parts.map((p: any) => p.text).join(' '))}"
                                            </p>
                                        </div>
                                        <button onClick={() => { playClick(); handleDeleteHistoryItem(msg.timestamp); }} className="p-1.5 opacity-0 group-hover:opacity-100 transition-all text-white/20 hover:text-red-500 bg-white/5 rounded-lg">
                                            <Trash2 size={12} />
                                        </button>
                                    </div>
                                    <div className="mt-2 text-[9px] font-black uppercase tracking-widest text-white/10 shrink-0 text-right">
                                        {new Date(msg.timestamp).toLocaleTimeString()}
                                    </div>
                                </div>
                            ))
                        ) : (
                            <div className="h-full flex flex-col items-center justify-center text-center py-20">
                                <History size={40} className="text-white/5 mb-4" />
                                <p className="text-[10px] font-black text-white/10 uppercase tracking-[0.3em]">No recent history</p>
                            </div>
                        )}
                    </div>

                    <div className="mt-8 pt-6 border-t border-white/5 flex items-center justify-between shrink-0">
                        <button
                            onClick={() => { playClick(); handleClearHistory(); }}
                            className="text-[9px] text-red-400/60 hover:text-red-400 font-black uppercase tracking-widest transition-colors"
                        >
                            Clear All History
                        </button>
                        <div className="text-[9px] text-white/20 font-black uppercase tracking-widest">
                            {voiceHistory ? voiceHistory.length : 0} Entries
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default HistoryModal;
