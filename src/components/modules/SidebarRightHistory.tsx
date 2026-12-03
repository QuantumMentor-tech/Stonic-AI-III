import React from 'react';
import { MessageSquare, Plus, Trash2, Clock, ChevronRight } from 'lucide-react';
import { Chat } from '../../types';
import { useAudio } from '../../hooks/useAudio';

interface SidebarRightHistoryProps {
    chats: Chat[];
    activeChatId: string;
    onNewChat: () => void;
    onSwitchChat: (id: string) => void;
    onDeleteChat: (id: string) => void;
}

const SidebarRightHistory: React.FC<SidebarRightHistoryProps> = ({
    chats,
    activeChatId,
    onNewChat,
    onSwitchChat,
    onDeleteChat
}) => {
    const { playClick } = useAudio();

    return (
        <div className="flex-1 flex flex-col min-h-0 w-full animate-in fade-in duration-700">
            {/* Clean Contrast Header */}
            <div className="flex items-center justify-between mb-8 px-1">
                <div className="flex flex-col gap-2">
                    <h3 className="text-[14px] font-bold uppercase tracking-[0.3em] text-white">History Sessions</h3>
                    <div className="h-[2px] w-12 bg-j-cyan shadow-[0_0_10px_rgba(0,229,255,0.4)]"></div>
                </div>

                <button
                    onClick={() => { playClick(); onNewChat(); }}
                    className="p-2 bg-white/[0.05] hover:bg-j-cyan/10 border border-white/10 hover:border-j-cyan/30 rounded-xl transition-all duration-300 group"
                    title="New Session"
                >
                    <Plus size={16} className="text-white/40 group-hover:text-j-cyan transition-colors" />
                </button>
            </div>

            {/* Contrast Chat List */}
            <div className="flex-1 overflow-y-auto space-y-3 pr-2 custom-scrollbar">
                {chats.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-20 bg-white/[0.02] border border-white/5 rounded-3xl">
                        <Clock size={24} className="mb-4 text-white/20" />
                        <span className="text-[10px] uppercase tracking-[0.2em] font-bold text-white/20">Memory Void</span>
                    </div>
                ) : (
                    chats.map((chat) => (
                        <div
                            key={chat.id}
                            className={`group relative py-5 px-5 rounded-2xl transition-all duration-300 cursor-pointer flex items-center justify-between gap-4 border ${activeChatId === chat.id
                                ? 'bg-white/[0.06] border-j-cyan/40 shadow-xl'
                                : 'bg-white/[0.02] border-white/5 hover:bg-white/[0.04] hover:border-white/10'
                                }`}
                            onClick={() => { playClick(); onSwitchChat(chat.id); }}
                        >
                            {/* Active Side Indicator */}
                            {activeChatId === chat.id && (
                                <div className="absolute left-0 top-4 bottom-4 w-1 bg-j-cyan rounded-r-full"></div>
                            )}

                            <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 mb-2">
                                    <span className={`text-[10px] font-bold uppercase tracking-widest ${activeChatId === chat.id ? 'text-j-cyan' : 'text-white/30'}`}>
                                        {new Date(chat.timestamp).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                                    </span>
                                </div>
                                <h4 className={`text-[14px] font-bold transition-colors ${activeChatId === chat.id ? 'text-white' : 'text-white/70 group-hover:text-white'}`}>
                                    {chat.title || 'Untitled Session'}
                                </h4>
                                <p className="text-[11px] text-white/30 truncate mt-1.5 group-hover:text-white/50 transition-colors">
                                    {chat.messages.length > 0
                                        ? (typeof chat.messages[chat.messages.length - 1].text === 'string'
                                            ? chat.messages[chat.messages.length - 1].text
                                            : 'Processing neural data...')
                                        : 'Awaiting transmission'}
                                </p>
                            </div>

                            <button
                                onClick={(e) => {
                                    e.stopPropagation();
                                    playClick();
                                    onDeleteChat(chat.id);
                                }}
                                className="p-2 opacity-0 group-hover:opacity-100 hover:bg-red-500/10 text-white/10 hover:text-red-400 rounded-lg transition-all"
                                title="Delete"
                            >
                                <Trash2 size={13} />
                            </button>
                        </div>
                    ))
                )}
            </div>
        </div>
    );
};

export default SidebarRightHistory;
