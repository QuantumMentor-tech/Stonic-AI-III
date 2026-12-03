import React, { useEffect } from 'react';
import { BrainCircuit, Paperclip, Bot } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import AgentActionDetails from '../AgentActionDetails';
import ChatMessageSteps from '../ChatMessageSteps';

interface ChatMessageListProps {
    messages: any[];
    messagesEndRef: React.RefObject<HTMLDivElement | null>;
}

const ChatMessageList: React.FC<ChatMessageListProps> = ({ messages, messagesEndRef }) => {
    // Filter out hidden messages, completely empty assistant messages (no text, no thought, no tools, no steps),
    // and explicitly hide background task status/tool tracing unless commanded otherwise.
    const visibleMessages = messages.filter((m: any) => {
        if (m.isHidden) return false;
        
        // Hide messages that are just internal task delegations or background statuses if they don't have text
        if (m.role === 'assistant') {
             // If it has steps but no text, it might be a background workflow. Let's hide it if it's explicitly internal or marked hidden.
             if (m.text === '[DELEGATION_COMPLETE]') return false; // Hide raw completion tags
             if (!m.isStreaming && !m.text?.trim() && !m.thought && !(m.toolTraces?.length) && !(m.steps?.length)) return false;
        }
        return true;
    });

    // Auto-scroll to bottom when new messages arrive or stream updates
    useEffect(() => {
        const timeoutId = setTimeout(() => {
            if (messagesEndRef.current) {
                messagesEndRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
            }
        }, 100);
        
        return () => clearTimeout(timeoutId);
    }, [visibleMessages, messagesEndRef]);

    return (
        <div className="flex-1 overflow-y-auto space-y-4 px-6 py-4 no-scrollbar scroll-smooth">
            {visibleMessages.length > 0 ? (
                <>
                    {visibleMessages.map((msg, idx) => (
                        <div key={msg.id || idx} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'} group animate-in fade-in slide-in-from-bottom-2 duration-300`}>
                            <div className="flex items-center gap-2 mb-1 px-1 w-full" style={{
                                justifyContent: msg.role === 'user' ? 'flex-end' : 'flex-start'
                            }}>
                                {msg.role !== 'user' ? (
                                    <div className="flex items-center gap-2 px-1 opacity-40 group-hover:opacity-100 transition-opacity">
                                        <div className="w-1.5 h-1.5 rounded-full bg-j-cyan shadow-[0_0_8px_rgba(0,229,255,0.4)]"></div>
                                        <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-white">Stonic AI</span>
                                    </div>
                                ) : (
                                    <div className="flex items-center gap-2 px-1 opacity-20 group-hover:opacity-100 transition-opacity">
                                        <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-white">You</span>
                                        <div className="w-1.5 h-1.5 rounded-full bg-white"></div>
                                    </div>
                                )}
                            </div>

                            <div className={`flex flex-col gap-2.5 ${msg.role === 'user' ? 'items-end ml-auto max-w-[85%]' : 'items-start w-full'}`}>
                                {msg.role !== 'user' && msg.steps && msg.steps.length > 0 ? (
                                    <ChatMessageSteps steps={msg.steps} isStreaming={msg.isStreaming} />
                                ) : (
                                    <>
                                        {/* Reasoning Bar (AI Only) - Hide if it's a background agent thought process to avoid clutter */}
                                        {msg.role !== 'user' && msg.thought != null && msg.thought !== '' && !msg.isHidden && (
                                            <div className={`w-full bg-[#13161a]/88 border-l-[3px] border-indigo-400/50 px-4 py-3 rounded-r-2xl transition-all duration-500 shadow-sm ${msg.isStreaming && !msg.text ? 'animate-pulse' : 'opacity-95'}`}>
                                                <div className="flex items-center gap-2 mb-2 opacity-50">
                                                    <div className="p-1 bg-indigo-500/10 rounded-lg">
                                                        <BrainCircuit size={13} className="text-indigo-400" />
                                                    </div>
                                                    <span className="text-[9px] font-bold text-indigo-300/80 uppercase tracking-[0.2em]">{msg.isStreaming ? 'AI is thinking...' : 'Thought Process'}</span>
                                                </div>
                                                <p className="text-[12.5px] text-white/72 leading-relaxed font-medium whitespace-pre-wrap selection:bg-indigo-500/20">
                                                    {msg.thought || 'Processing intel...'}
                                                </p>
                                                {msg.isStreaming && !msg.text && (
                                                    <div className="mt-3 flex gap-1.5 px-0.5">
                                                        <div className="w-1 h-1 rounded-full bg-indigo-500/20 animate-bounce [animation-delay:-0.3s]"></div>
                                                        <div className="w-1 h-1 rounded-full bg-indigo-500/20 animate-bounce [animation-delay:-0.15s]"></div>
                                                        <div className="w-1 h-1 rounded-full bg-indigo-500/20 animate-bounce"></div>
                                                    </div>
                                                )}
                                            </div>
                                        )}

                                        {/* Tool Executions */}
                                        {msg.toolTraces && msg.toolTraces.length > 0 && (
                                            <div className="flex flex-col gap-1 w-full mt-1 mb-1 relative z-10 pl-1 max-w-[85%] self-start">
                                                {msg.toolTraces.map((tt: any, idx: number) => {
                                                    const matchingCall = msg.toolCalls?.find((tc: any) => (tc.function?.name || tc.name) === tt.name);
                                                    return (
                                                        <AgentActionDetails
                                                            key={idx}
                                                            trace={tt}
                                                            toolCall={matchingCall}
                                                        />
                                                    );
                                                })}
                                            </div>
                                        )}

                                        {/* Response Bubble — only show if text is a non-empty string */}
                                        {((msg.text && typeof msg.text === 'string' && msg.text.trim()) || (msg.isStreaming && !msg.thought && !msg.toolTraces?.length)) && (
                                            <div className={`p-4 rounded-2xl text-[15px] leading-relaxed max-w-full border shadow-sm transition-all duration-300 ${msg.role === 'user'
                                                ? 'bg-[#1a1f24] border-white/10 text-white/90'
                                                : msg.isStreaming
                                                    ? 'bg-[#0e1216] border-j-cyan/20 text-white/70 italic'
                                                    : 'bg-[#11151a] border-white/10 text-white shadow-lg'
                                                }`}>
                                                {msg.attachments && msg.attachments.length > 0 && (
                                                    <div className={`flex flex-wrap gap-2 mb-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                                                        {msg.attachments.map((file: any, fIdx: number) => {
                                                            const isImage = file.mimeType?.startsWith('image/') || file.name.match(/\.(jpg|jpeg|png|gif|webp)$/i);
                                                            return isImage ? (
                                                                <div key={fIdx} className="relative w-32 h-32 rounded-xl overflow-hidden border border-white/10 bg-black/20 group/msgfile shadow-xl">
                                                                    <img
                                                                        src={`data:${file.mimeType || 'image/png'};base64,${file.data}`}
                                                                        alt="attachment"
                                                                        className="w-full h-full object-cover transition-transform duration-500 group-hover/msgfile:scale-110"
                                                                    />
                                                                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent opacity-0 group-hover/msgfile:opacity-100 transition-opacity flex items-end p-2">
                                                                        <span className="text-[8px] font-bold text-white/70 uppercase truncate">{file.name}</span>
                                                                    </div>
                                                                </div>
                                                            ) : (
                                                                <div key={fIdx} className="flex items-center gap-2 px-3 py-2 bg-white/5 border border-white/10 rounded-xl text-[11px] text-white/60">
                                                                    <Paperclip size={12} className="text-j-cyan" />
                                                                    <span className="truncate max-w-[120px]">{file.name}</span>
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                )}

                                                <div className="markdown-container">
                                                    <ReactMarkdown
                                                        remarkPlugins={[remarkGfm]}
                                                        components={{
                                                            p: ({ children }) => <div className="mb-3 last:mb-0">{children}</div>,
                                                            code: ({ node, inline, className, children, ...props }: any) => {
                                                                return !inline ? (
                                                                    <div className="my-4 p-4 bg-black/40 rounded-xl border border-white/10 font-mono text-[13px] overflow-x-auto no-scrollbar">
                                                                        {children}
                                                                    </div>
                                                                ) : (
                                                                    <code className="bg-white/10 px-1.5 py-0.5 rounded text-white font-mono" {...props}>
                                                                        {children}
                                                                    </code>
                                                                );
                                                            },
                                                            ul: ({ children }) => <ul className="list-disc pl-5 mb-3 space-y-1.5">{children}</ul>,
                                                            ol: ({ children }) => <ol className="list-decimal pl-5 mb-3 space-y-1.5">{children}</ol>,
                                                            li: ({ children }) => <li className="mb-1">{children}</li>,
                                                            strong: ({ children }) => <strong className="font-bold text-white mb-2">{children}</strong>,
                                                            hr: () => null,
                                                            table: ({ children }) => (
                                                                <div className="my-2 overflow-x-auto rounded-xl border border-white/10">
                                                                    <table className="w-full text-[13px] text-left border-collapse">{children}</table>
                                                                </div>
                                                            ),
                                                            thead: ({ children }) => <thead className="bg-white/5">{children}</thead>,
                                                            th: ({ children }) => <th className="px-4 py-2 border-b border-white/10 font-bold text-white/90">{children}</th>,
                                                            td: ({ children }) => <td className="px-4 py-2 border-b border-white/5 text-white/70">{children}</td>
                                                        }}
                                                    >
                                                        {msg.text || ''}
                                                    </ReactMarkdown>
                                                </div>
                                                {msg.isStreaming && <span className="inline-block w-1.5 h-4 bg-j-cyan ml-2 animate-pulse align-middle"></span>}
                                            </div>
                                        )}
                                    </>
                                )}
                            </div>
                        </div>
                    ))}
                    <div ref={messagesEndRef} />
                </>
            ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-center opacity-40">
                    <div className="w-16 h-16 border-2 border-white/10 rounded-3xl flex items-center justify-center mb-6 rotate-12 transition-transform hover:rotate-0 duration-700">
                        <Bot size={32} className="text-white" />
                    </div>
                    <h3 className="text-white font-bold text-sm tracking-widest uppercase mb-3">System Ready</h3>
                    <p className="text-white/60 text-[13px] leading-relaxed max-w-[240px]">
                        Aapka personal AI assistant. Bataye main kaise madad kar sakta hoon?
                    </p>
                </div>
            )}
        </div>
    );
};

export default ChatMessageList;
