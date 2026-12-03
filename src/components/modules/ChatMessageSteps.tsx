import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { MessageStep } from '../../types';
import ThinkingBlock from './ThinkingBlock';
import ActionBlock from './ActionBlock';
import StatusChip from './StatusChip';

interface ChatMessageStepsProps {
    steps: MessageStep[];
    isStreaming?: boolean;
}

const ChatMessageSteps: React.FC<ChatMessageStepsProps> = ({ steps, isStreaming }) => {
    if (!steps || steps.length === 0) return null;

    return (
        <div className="flex flex-col gap-2 w-full relative">
            {/* Vertical timeline connector */}
            <div className="absolute left-[9px] top-4 bottom-4 w-[1px] bg-gradient-to-b from-white/[0.06] via-white/[0.04] to-transparent pointer-events-none z-0"></div>

            {steps.map((step, idx) => (
                <div
                    key={step.id}
                    className="relative pl-6 animate-in fade-in slide-in-from-bottom-1 duration-300"
                    style={{ animationDelay: `${Math.min(idx * 50, 300)}ms` }}
                >
                    {/* Timeline dot */}
                    <div className={`absolute left-[5px] top-2.5 w-[9px] h-[9px] rounded-full border z-10 transition-all duration-300 ${step.type === 'thinking'
                            ? 'bg-indigo-500/20 border-indigo-500/40'
                            : step.type === 'action'
                                ? step.isActive
                                    ? 'bg-amber-500/30 border-amber-500/50 shadow-[0_0_6px_rgba(245,158,11,0.3)] animate-pulse'
                                    : step.toolTrace?.success === false
                                        ? 'bg-red-500/20 border-red-500/40'
                                        : 'bg-j-cyan/20 border-j-cyan/40'
                                : step.type === 'response'
                                    ? 'bg-white/10 border-white/20'
                                    : 'bg-white/5 border-white/10'
                        }`}></div>

                    {/* Step content */}
                    {step.type === 'thinking' && (
                        <ThinkingBlock
                            content={step.content}
                            isActive={isStreaming && idx === steps.length - 1}
                            defaultCollapsed={true}
                        />
                    )}

                    {step.type === 'action' && (
                        <ActionBlock
                            toolName={step.toolName || step.content || 'Processing...'}
                            toolArgs={step.toolArgs}
                            toolTrace={step.toolTrace}
                            isActive={step.isActive}
                        />
                    )}

                    {step.type === 'status' && (
                        <StatusChip label={step.content || '...'} />
                    )}

                    {step.type === 'response' && (
                        <div className="bg-[#11151a] border border-white/10 rounded-xl p-3.5 text-[14px] leading-relaxed text-white shadow-sm">
                            <div className="markdown-container">
                                <ReactMarkdown
                                    remarkPlugins={[remarkGfm]}
                                    components={{
                                        p: ({ children }) => <div className="mb-2.5 last:mb-0">{children}</div>,
                                        code: ({ node, inline, className, children, ...props }: any) => {
                                            return !inline ? (
                                                <div className="my-3 p-3 bg-black/40 rounded-xl border border-white/10 font-mono text-[12px] overflow-x-auto no-scrollbar">
                                                    {children}
                                                </div>
                                            ) : (
                                                <code className="bg-white/10 px-1.5 py-0.5 rounded text-white font-mono text-[12px]" {...props}>
                                                    {children}
                                                </code>
                                            );
                                        },
                                        ul: ({ children }) => <ul className="list-disc pl-5 mb-2.5 space-y-1">{children}</ul>,
                                        ol: ({ children }) => <ol className="list-decimal pl-5 mb-2.5 space-y-1">{children}</ol>,
                                        li: ({ children }) => <li className="mb-0.5">{children}</li>,
                                        strong: ({ children }) => <strong className="font-bold text-white">{children}</strong>,
                                        hr: () => null,
                                        table: ({ children }) => (
                                            <div className="my-2 overflow-x-auto rounded-xl border border-white/10">
                                                <table className="w-full text-[12px] text-left border-collapse">{children}</table>
                                            </div>
                                        ),
                                        thead: ({ children }) => <thead className="bg-white/5">{children}</thead>,
                                        th: ({ children }) => <th className="px-3 py-1.5 border-b border-white/10 font-bold text-white/90">{children}</th>,
                                        td: ({ children }) => <td className="px-3 py-1.5 border-b border-white/5 text-white/70">{children}</td>
                                    }}
                                >
                                    {step.content || ''}
                                </ReactMarkdown>
                            </div>
                            {isStreaming && idx === steps.length - 1 && (
                                <span className="inline-block w-1.5 h-3.5 bg-j-cyan ml-1 animate-pulse align-middle"></span>
                            )}
                        </div>
                    )}
                </div>
            ))}
        </div>
    );
};

export default ChatMessageSteps;
