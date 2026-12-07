import { useState, useEffect } from 'react';
import { Brain, X, Plus, RefreshCw, FileText, Clock, Trash2 } from 'lucide-react';
import { useAudio } from '../../hooks/useAudio';

interface MemoryModalProps {
    isOpen: boolean;
    onClose: () => void;
    memories: any[];
    newMemoryInput: string;
    setNewMemoryInput: (val: string) => void;
    handleAddMemory: () => void;
    handleDeleteMemory: (id: string) => void;
    memoryInputRef: React.RefObject<HTMLInputElement | null>;
}

const MemoryModal: React.FC<MemoryModalProps> = ({
    isOpen,
    onClose,
    newMemoryInput,
    setNewMemoryInput,
    handleAddMemory,
    memoryInputRef
}) => {
    const { playClick } = useAudio();
    const [memoryMd, setMemoryMd] = useState('');
    const [loading, setLoading] = useState(false);

    const electronAPI = (window as any).electronAPI;

    const loadBootstrapFiles = async () => {
        setLoading(true);
        try {
            const data = await electronAPI.invoke('read-bootstrap-files');
            setMemoryMd(data?.memory || '');
        } catch (e) {
            console.error('Failed to load bootstrap files:', e);
        }
        setLoading(false);
    };

    useEffect(() => {
        if (isOpen) loadBootstrapFiles();
    }, [isOpen]);

    const parseContent = (text: string) => {
        if (!text) return [];
        return text.split('\n').filter(line => {
            const trimmed = line.trim();
            // Filter out internal comments, headers, empty stars, and standard horizontal rules
            return trimmed && !trimmed.startsWith('---') && !trimmed.startsWith('#') && !trimmed.startsWith('*(') && trimmed !== '*';
        }).map(line => {
            let content = line.trim();
            if (content.startsWith('- ') || content.startsWith('* ')) {
                content = content.substring(2);
            }
            return content;
        });
    };

    const handleDeleteFromMd = async (itemText: string) => {
        setLoading(true);
        const lines = memoryMd.split('\n');
        // Filter out the line that includes the text
        const updatedLines = lines.filter(line => !line.includes(itemText));
        const newMd = updatedLines.join('\n');
        
        await electronAPI.invoke('write-bootstrap-file', {
            filename: 'MEMORY.md',
            content: newMd
        });
        
        await loadBootstrapFiles();
    };

    const handleSaveFact = async () => {
        if (!newMemoryInput.trim()) return;
        setLoading(true);
        
        const dateStr = new Date().toISOString().split('T')[0];
        const newEntry = `- [${dateStr}] ${newMemoryInput.trim().replace(/\n/g, ' ')}`;
        
        // Prepend new entry to the top of the file
        const newMd = newEntry + '\n' + (memoryMd || '');
        
        await electronAPI.invoke('write-bootstrap-file', {
            filename: 'MEMORY.md',
            content: newMd
        });
        
        // Let the parent also update the state/json array
        handleAddMemory(); 
        
        await loadBootstrapFiles();
    };

    const formatText = (text: string) => {
        const parts = text.split(/(\*\*.*?\*\*)/g);
        return parts.map((part, i) => {
            if (part.startsWith('**') && part.endsWith('**')) {
                return <strong key={i} className="text-white font-bold">{part.slice(2, -2)}</strong>;
            }
            return <span key={i}>{part}</span>;
        });
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-300">
            <div className="absolute inset-0" onClick={onClose} />

            <div className="w-full max-w-2xl bg-[#0c0d10] border border-white/5 rounded-2xl shadow-[0_32px_64px_-12px_rgba(0,0,0,1)] overflow-hidden relative z-10 animate-in zoom-in-95 duration-300 flex flex-col max-h-[85vh]">
                <div className="p-8 flex flex-col flex-1 overflow-hidden">

                    {/* Header */}
                    <div className="flex justify-between items-center mb-6">
                        <div className="flex items-center gap-3">
                            <Brain size={20} className="text-white/60" />
                            <div>
                                <h2 className="text-lg font-bold text-white tracking-tight leading-none">Intelligence Hub</h2>
                                <p className="text-[10px] text-white/20 uppercase tracking-[0.2em] font-black mt-1">Persistent Memory System</p>
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                            <button onClick={() => { playClick(); loadBootstrapFiles(); }} className="p-2 hover:bg-white/5 rounded-lg text-white/30 hover:text-white transition-all" title="Refresh">
                                <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
                            </button>
                            <button onClick={onClose} className="p-2 hover:bg-white/5 rounded-lg text-white/40 hover:text-white transition-all">
                                <X size={20} />
                            </button>
                        </div>
                    </div>

                    {/* Add Memory Input */}
                    <div className="mb-6 bg-white/[0.015] border border-white/5 rounded-2xl p-5 shadow-inner">
                        <label className="text-[10px] font-black text-white/30 uppercase tracking-widest mb-3 block flex items-center gap-2">
                            <Plus size={12} className="text-j-cyan" /> Add New Memory/Fact
                        </label>
                        <div className="relative">
                            <textarea
                                ref={memoryInputRef as any}
                                value={newMemoryInput}
                                onChange={(e) => setNewMemoryInput(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter' && !e.shiftKey) {
                                        e.preventDefault();
                                        if (newMemoryInput.trim()) {
                                            handleSaveFact();
                                        }
                                    }
                                }}
                                placeholder="State a fact, preference, or rule for Cortexa to remember..."
                                className="w-full min-h-[80px] bg-black/40 border border-white/10 rounded-xl p-3.5 text-xs text-white focus:outline-none focus:border-j-cyan/50 focus:ring-1 focus:ring-j-cyan/50 transition-all placeholder:text-white/20 resize-none leading-relaxed"
                                disabled={loading}
                            />
                            <div className="flex justify-between items-center mt-3">
                                <span className="text-[10px] text-white/20">Press <kbd className="px-1.5 py-0.5 bg-white/10 rounded-md text-white/40 font-mono">Enter</kbd> to add</span>
                                <button
                                    onClick={() => {
                                        if (newMemoryInput.trim()) {
                                            handleSaveFact();
                                        }
                                    }}
                                    disabled={!newMemoryInput.trim() || loading}
                                    className="px-5 py-2.5 bg-j-cyan text-black rounded-lg hover:bg-j-cyan/90 disabled:bg-white/10 disabled:text-white/30 transition-all font-bold text-xs shadow-lg shadow-j-cyan/20 active:scale-95 flex items-center gap-2 border border-black/10"
                                >
                                    {loading ? <RefreshCw size={14} className="animate-spin" /> : <Plus size={14} />}
                                    Save Memory
                                </button>
                            </div>
                        </div>
                    </div>



                    <div className="flex-1 overflow-y-auto no-scrollbar pr-2 pb-2">
                        {parseContent(memoryMd).length > 0 ? (
                            <div className="space-y-2.5">
                                {parseContent(memoryMd).map((item, idx) => (
                                    <div key={idx} className="p-4 bg-white/[0.02] hover:bg-white/[0.04] border border-white/5 rounded-xl transition-all group flex gap-3.5 items-start relative overflow-hidden">
                                        <div className="mt-0.5"><Brain size={14} className="text-emerald-500/70" /></div>
                                        <div className="text-[11.5px] text-white/70 leading-relaxed font-medium flex-1 pr-6">
                                            {formatText(item)}
                                        </div>
                                        <button 
                                            onClick={() => handleDeleteFromMd(item)}
                                            className="absolute right-3 top-1/2 -translate-y-1/2 p-2 text-white/20 hover:text-red-400 hover:bg-red-400/10 rounded-lg opacity-0 group-hover:opacity-100 transition-all"
                                            title="Delete Fact"
                                        >
                                            <Trash2 size={14} />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="h-full flex flex-col items-center justify-center text-center py-20">
                                <Brain size={40} className="text-white/5 mb-4" />
                                <p className="text-[10px] font-black text-white/10 uppercase tracking-[0.3em]">Memory is empty</p>
                                <p className="text-[9px] text-white/5 mt-2">Ask Cortexa to remember things — they'll appear here</p>
                            </div>
                        )}
                    </div>

                    <div className="mt-6 pt-4 border-t border-white/5 flex items-center justify-between shrink-0">
                        <div className="text-[9px] text-white/30 font-black uppercase tracking-widest">
                            Source: <span className="text-emerald-500/60">MEMORY.md</span>
                        </div>
                        <div className="text-[9px] text-white/20 font-black uppercase tracking-widest">
                            {parseContent(memoryMd).length} Entries
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default MemoryModal;
