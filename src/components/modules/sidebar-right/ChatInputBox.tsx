import React, { useState, useRef } from 'react';
import { Send, Square, ArrowUp, Plus } from 'lucide-react';

interface ChatInputBoxProps {
    chatInput: string;
    setChatInput: (val: string) => void;
    handleManualChatSend: () => void;
    isTextAgentProcessing: boolean;
    setAttachedFiles: (files: any[] | ((prev: any[]) => any[])) => void;
    attachedFiles: any[];
    currentWidth: number;
}

const ChatInputBox: React.FC<ChatInputBoxProps> = ({
    chatInput,
    setChatInput,
    handleManualChatSend,
    isTextAgentProcessing,
    setAttachedFiles,
    attachedFiles,
    currentWidth
}) => {
    const canSendManualMessage = chatInput.trim().length > 0 && !isTextAgentProcessing;
    const canStopManualMessage = isTextAgentProcessing;


    const handlePaste = async (e: React.ClipboardEvent) => {
        const items = e.clipboardData.items;
        let imageFound = false;

        for (const item of items) {
            if (item.type.indexOf('image') !== -1) {
                const file = item.getAsFile();
                if (file) {
                    imageFound = true;
                    if (attachedFiles.length >= 5) return;

                    const reader = new FileReader();
                    reader.onload = (event) => {
                        const dataUrl = event.target?.result as string;
                        const base64 = dataUrl.split(',')[1];
                        const newFile = {
                            name: `pasted_image_${Date.now()}.png`,
                            data: dataUrl, // Keep it as dataUrl for preview, logic handles base64 extraction
                            mimeType: file.type,
                            isPasted: true
                        };
                        setAttachedFiles(prev => [...prev.slice(-4), newFile]); // Limit to 5
                    };
                    reader.readAsDataURL(file);
                }
            }
        }
    };

    const removeFile = (idx: number) => {
        setAttachedFiles(prev => prev.filter((_, i) => i !== idx));
    };

    return (
        <div className={`px-${currentWidth < 180 ? '2' : '4'} pt-3 pb-3 relative z-10 flex flex-col gap-2`}>
            {/* Attachment Previews */}
            {attachedFiles.length > 0 && (
                <div className="flex gap-2 px-1 overflow-x-auto no-scrollbar pb-1">
                    {attachedFiles.map((file, idx) => (
                        <div 
                            key={idx} 
                            className="relative group shrink-0 w-16 h-16 rounded-xl border border-white/10 bg-black/40 overflow-hidden shadow-lg animate-in fade-in zoom-in duration-300"
                        >
                            <img 
                                src={file.data.startsWith('data:') ? file.data : `data:${file.mimeType};base64,${file.data}`} 
                                alt="preview" 
                                className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity"
                            />
                            <div className="absolute inset-0 bg-j-cyan/10 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />
                            <button
                                onClick={() => removeFile(idx)}
                                className="absolute top-1 right-1 w-5 h-5 bg-black/60 rounded-full flex items-center justify-center text-white/80 hover:bg-j-crimson hover:text-white transition-all scale-75 group-hover:scale-100"
                            >
                                <Plus size={12} className="rotate-45" />
                            </button>
                        </div>
                    ))}
                </div>
            )}

            <div
                className="rounded-2xl border border-white/10 bg-[#2c2f36] p-1.5 flex items-end gap-2 shadow-lg focus-within:border-white/30 focus-within:bg-[#343741] transition-all duration-300 mx-1"
                onPaste={handlePaste}
            >
                <textarea
                    value={chatInput}
                    onChange={(e) => {
                        setChatInput(e.target.value);
                        e.target.style.height = 'auto';
                        e.target.style.height = `${Math.min(e.target.scrollHeight, 200)}px`;
                    }}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            if (canSendManualMessage || canStopManualMessage || attachedFiles.length > 0) {
                                handleManualChatSend();
                                e.currentTarget.style.height = 'auto';
                            }
                        }
                    }}
                    rows={1}
                    style={{ height: 'auto', minHeight: '40px' }}
                    placeholder={isTextAgentProcessing ? "Working..." : "Type instruction..."}
                    className="flex-1 bg-transparent text-[14px] text-white/90 placeholder:text-white/40 py-2.5 pl-3 outline-none resize-none no-scrollbar leading-relaxed bottom-chat-input-textarea font-medium"
                />

                <div className="flex flex-col gap-1 pb-0.5 pr-0.5">
                    {/* Send / Stop Button */}
                    <button
                        type="button"
                        onClick={() => {
                            handleManualChatSend();
                            const textarea = document.querySelector('.bottom-chat-input-textarea') as HTMLTextAreaElement;
                            if (textarea) textarea.style.height = 'auto';
                        }}
                        disabled={!canSendManualMessage && !canStopManualMessage && attachedFiles.length === 0}
                        className={`h-9 w-9 shrink-0 rounded-[10px] flex items-center justify-center transition-all duration-300 ${canStopManualMessage
                            ? 'bg-red-500 hover:bg-red-600 text-white shadow-md'
                            : (canSendManualMessage || attachedFiles.length > 0)
                                ? 'bg-[#5b616b] hover:bg-[#727986] text-white shadow-md'
                                : 'bg-white/5 text-white/20 cursor-not-allowed'
                            }`}
                        title={canStopManualMessage ? 'Halt operation' : 'Transmit signal'}
                    >
                        {isTextAgentProcessing ? <Square size={14} fill="currentColor" /> : <ArrowUp size={18} strokeWidth={2.5} />}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default ChatInputBox;
