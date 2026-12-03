import React, { useState } from 'react';
import { BrainCircuit, ChevronDown, ChevronUp } from 'lucide-react';

interface ThinkingBlockProps {
    content: string;
    isActive?: boolean;
    defaultCollapsed?: boolean;
}

const ThinkingBlock: React.FC<ThinkingBlockProps> = ({
    content,
    isActive = false,
    defaultCollapsed = true
}) => {
    const [isExpanded, setIsExpanded] = useState(!defaultCollapsed);

    const previewLines = content.split('\n').slice(0, 2).join('\n');
    const hasMore = content.split('\n').length > 2 || content.length > 160;
    const displayContent = isExpanded ? content : previewLines.slice(0, 160);

    return (
        <div className={`w-full bg-[#13161a]/80 border-l-[3px] border-indigo-500/30 rounded-r-xl transition-all duration-500 overflow-hidden ${isActive ? 'animate-pulse border-indigo-400/50' : ''}`}>
            <div
                className="flex items-center gap-2 px-3 py-2 cursor-pointer hover:bg-indigo-500/5 transition-colors select-none"
                onClick={() => hasMore && setIsExpanded(!isExpanded)}
            >
                <div className="p-1 bg-indigo-500/10 rounded-md">
                    <BrainCircuit size={11} className="text-indigo-400/70" />
                </div>
                <span className="text-[9px] font-bold text-indigo-300/60 uppercase tracking-[0.2em] flex-1">
                    {isActive ? 'Thinking...' : 'Reasoning'}
                </span>
                {hasMore && (
                    <div className="text-indigo-300/30 hover:text-indigo-300/50 transition-colors">
                        {isExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                    </div>
                )}
            </div>
            <div className={`px-3 pb-2.5 transition-all duration-300 ${isExpanded ? 'max-h-[500px]' : 'max-h-[60px]'} overflow-hidden`}>
                <p className="text-[11.5px] text-white/20 leading-relaxed font-medium whitespace-pre-wrap selection:bg-indigo-500/20">
                    {displayContent}
                    {!isExpanded && hasMore && <span className="text-indigo-400/30"> ...</span>}
                </p>
            </div>
            {isActive && (
                <div className="px-3 pb-2.5 flex gap-1">
                    <div className="w-1 h-1 rounded-full bg-indigo-500/25 animate-bounce [animation-delay:-0.3s]"></div>
                    <div className="w-1 h-1 rounded-full bg-indigo-500/25 animate-bounce [animation-delay:-0.15s]"></div>
                    <div className="w-1 h-1 rounded-full bg-indigo-500/25 animate-bounce"></div>
                </div>
            )}
        </div>
    );
};

export default ThinkingBlock;
