import React, { useState, useEffect, useLayoutEffect, useCallback, useRef } from 'react';
import {
    Search,
    Edit3,
    Trash2,
    X,
    Maximize2,
    Check,
    Minimize2,
    Plus,
    ArrowLeft,
    Clock,
    FileText
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import mermaid from 'mermaid';

mermaid.initialize({
    startOnLoad: false,
    theme: 'dark',
    securityLevel: 'loose',
    fontFamily: 'Inter, sans-serif'
});

interface WorkspaceFile {
    name: string;
    path: string;
    type: 'markdown' | 'other';
    content?: string;
    preview?: string;
    timestamp?: number;
}

interface MarkdownWorkspaceProps {
    notesPath: string;
    isExpanded?: boolean;
    toggleExpand?: () => void;
}

const MarkdownWorkspace: React.FC<MarkdownWorkspaceProps> = ({ isExpanded, toggleExpand }) => {
    const [files, setFiles] = useState<WorkspaceFile[]>([]);
    const [activeFile, setActiveFile] = useState<WorkspaceFile | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [isEditing, setIsEditing] = useState(false);
    const [editContent, setEditContent] = useState('');
    const [editTitle, setEditTitle] = useState('');
    const [showDeleteConfirm, setShowDeleteConfirm] = useState<string | null>(null);
    const mermaidRef = useRef<HTMLDivElement>(null);

    const refreshFiles = useCallback(async () => {
        try {
            const targetPath = await (window as any).electronAPI.invoke('get-notes-path');
            const fileNames: string[] = await (window as any).electronAPI.invoke('system-fs-op', {
                operation: 'read-dir',
                path: targetPath
            });

            // Filter for notes
            const noteNames = fileNames.filter((f: string) => !f.startsWith('.') && (f.endsWith('.md') || f.endsWith('.txt')));

            const workspaceFiles: WorkspaceFile[] = await Promise.all(noteNames.map(async (name) => {
                const path = `${targetPath}/${name}`;
                let content = '';
                try {
                    content = await (window as any).electronAPI.invoke('system-fs-op', {
                        operation: 'read-file',
                        path
                    });
                } catch (e) {}
                
                return {
                    name: name.replace(/\.(md|txt)$/, ''),
                    path,
                    type: 'markdown',
                    content,
                    preview: content.substring(0, 150) + (content.length > 150 ? '...' : ''),
                    timestamp: Date.now() // Fake/Fallback timestamp, real ordering usually requires fs.stat
                };
            }));
            
            // Sort alphabetically for simplicity since timestamp isn't perfectly provided by read-dir
            workspaceFiles.sort((a, b) => a.name.localeCompare(b.name));
            setFiles(workspaceFiles);
            setIsLoading(false);
        } catch (error) {
            console.error('Failed to load workspace files:', error);
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        refreshFiles();
        const interval = setInterval(refreshFiles, 10000); // Check every 10s
        return () => clearInterval(interval);
    }, [refreshFiles]);

    // Re-render mermaid diagrams when viewing a note
    useLayoutEffect(() => {
        if (activeFile && !isEditing) {
            mermaid.run({
                querySelector: '.mermaid'
            }).catch(e => console.log('Mermaid error', e));
        }
    }, [activeFile, isEditing]);

    const handleCreateNote = async () => {
        const title = `Note_${new Date().getTime()}`;
        const targetPath = await (window as any).electronAPI.invoke('get-notes-path');
        const path = `${targetPath}/${title}.md`;

        const newFile: WorkspaceFile = {
            name: title,
            path,
            type: 'markdown',
            content: '',
            preview: '',
            timestamp: Date.now()
        };

        try {
            await (window as any).electronAPI.invoke('system-fs-op', {
                operation: 'write-file',
                path,
                content: ''
            });
            setActiveFile(newFile);
            setEditTitle('New Note');
            setEditContent('');
            setIsEditing(true);
            refreshFiles();
        } catch (e) {
            console.error('Create note failed', e);
        }
    };

    const handleOpenNote = (file: WorkspaceFile) => {
        setActiveFile(file);
        setEditTitle(file.name);
        setEditContent(file.content || '');
        setIsEditing(false);
    };

    const handleCloseNote = () => {
        setActiveFile(null);
        setIsEditing(false);
        refreshFiles();
    };

    const handleSaveNote = async () => {
        if (!activeFile) return;
        try {
            let currentPath = activeFile.path;
            const targetPath = await (window as any).electronAPI.invoke('get-notes-path');
            const safeTitle = editTitle.trim().replace(/[/\\?%*:|"<>]/g, '-') || 'Untitled';
            
            // Re-identify if title changed
            if (safeTitle !== activeFile.name) {
                const newPath = `${targetPath}/${safeTitle}.md`;
                try {
                    await (window as any).electronAPI.invoke('system-fs-op', {
                        operation: 'rename',
                        path: currentPath,
                        dest: newPath
                    });
                    currentPath = newPath;
                } catch(e) {
                    console.log('Rename issue, saving to old name');
                }
            }

            await (window as any).electronAPI.invoke('system-fs-op', {
                operation: 'write-file',
                path: currentPath,
                content: editContent
            });

            setActiveFile({
                ...activeFile,
                name: safeTitle,
                path: currentPath,
                content: editContent
            });
            
            setIsEditing(false);
            refreshFiles();
        } catch (e) {
            console.error('Save failed', e);
        }
    };

    const handleDelete = async (file: WorkspaceFile, isFromEditor = false) => {
        try {
            await (window as any).electronAPI.invoke('system-fs-op', {
                operation: 'delete',
                path: file.path
            });
            if (isFromEditor) handleCloseNote();
            refreshFiles();
            setShowDeleteConfirm(null);
        } catch (e) {
            console.error('Delete failed:', e);
        }
    };

    const filteredFiles = files.filter(f => f.name.toLowerCase().includes(searchQuery.toLowerCase()) || (f.content || '').toLowerCase().includes(searchQuery.toLowerCase()));

    const renderMarkdown = (content: string) => (
        <div className="markdown-container max-w-4xl mx-auto pb-32 pt-8" ref={mermaidRef}>
            <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={{
                    h1: ({ children }) => <h1 className="text-3xl font-extrabold text-[#00e5ff] mb-8 tracking-tight mt-12">{children}</h1>,
                    h2: ({ children }) => <h2 className="text-2xl font-semibold text-[#e5e7eb] mb-6 mt-10 pb-2 border-b border-[#00e5ff]/20">{children}</h2>,
                    h3: ({ children }) => <h3 className="text-xl font-medium text-[#d1d5db] mb-4 mt-8">{children}</h3>,
                    p: ({ children }) => <p className="text-white/70 leading-relaxed mb-6 text-[15px] font-light">{children}</p>,
                    ul: ({ children }) => <ul className="list-disc pl-5 mb-6 space-y-2 text-white/70 font-light">{children}</ul>,
                    ol: ({ children }) => <ol className="list-decimal pl-5 mb-6 space-y-2 text-white/70 font-light">{children}</ol>,
                    blockquote: ({ children }) => (
                        <blockquote className="border-l-2 border-[#00e5ff]/40 pl-6 py-2 my-8 text-white/50 italic text-[15px] bg-[#00e5ff]/[0.02]">
                            {children}
                        </blockquote>
                    ),
                    code: ({ node, inline, className, children, ...props }: any) => {
                        const match = /language-(\w+)/.exec(className || '');
                        const isMermaid = match && match[1] === 'mermaid';

                        if (isMermaid) {
                            return (
                                <div className="mermaid my-8 bg-black/40 p-4 rounded-xl flex justify-center overflow-x-auto border border-[#00e5ff]/10">
                                    {String(children).replace(/\n$/, '')}
                                </div>
                            );
                        }

                        return !inline ? (
                            <div className="my-8 p-6 bg-black/50 rounded-xl border border-[#00e5ff]/10 font-mono text-[13px] overflow-x-auto selection:bg-[#00e5ff]/20 text-[#00e5ff]/80">
                                {children}
                            </div>
                        ) : (
                            <code className="bg-[#00e5ff]/10 px-1.5 py-0.5 rounded-md text-[#00e5ff] font-mono text-[0.9em] border border-[#00e5ff]/20" {...props}>
                                {children}
                            </code>
                        );
                    },
                    table: ({ children }) => (
                        <div className="my-8 overflow-x-auto rounded-xl border border-[#00e5ff]/10 bg-black/40">
                            <table className="w-full text-sm text-left">{children}</table>
                        </div>
                    ),
                    thead: ({ children }) => <thead className="bg-[#0b141b] uppercase text-xs font-semibold text-[#00e5ff]/70">{children}</thead>,
                    th: ({ children }) => <th className="px-6 py-4 border-b border-[#00e5ff]/10">{children}</th>,
                    td: ({ children }) => <td className="px-6 py-4 border-b border-[#00e5ff]/10 text-white/70">{children}</td>
                }}
            >
                {content}
            </ReactMarkdown>
        </div>
    );

    return (
        <div className="flex-1 flex flex-col relative overflow-hidden border border-[rgba(0,229,255,0.12)] bg-[#0b141b] rounded-[2rem] lg:rounded-[2.5rem] shadow-[0_0_40px_rgba(0,229,255,0.06),inset_0_1px_0_rgba(0,229,255,0.05)] group transition-all duration-300">
            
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

            {/* Header Bar */}
            <div className="flex-none flex items-center justify-between px-6 pt-5 pb-3 relative z-20 border-b border-white/[0.04]">
                <div className="flex items-center gap-3">
                    {activeFile && (
                        <button onClick={handleCloseNote} className="p-1.5 -ml-1.5 rounded-lg text-white/40 hover:text-white hover:bg-white/5 transition-all">
                            <ArrowLeft size={16} />
                        </button>
                    )}
                    <div className="flex flex-col">
                        <h2 className="text-[11px] font-mono text-[#00e5ff] tracking-widest uppercase font-bold flex items-center gap-2">
                            <FileText size={12} className="text-[#00e5ff]/70" />
                            {activeFile ? (isEditing ? 'Edit Intel Node' : 'View Intel Node') : 'Notes Intelligence'}
                        </h2>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    {!activeFile && (
                        <div className="relative hidden md:block">
                            <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-white/30" />
                            <input
                                type="text"
                                placeholder="Search logs..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="bg-black/30 border border-[#00e5ff]/15 rounded-md py-1 pl-7 pr-3 text-[10px] text-white/80 placeholder-white/30 focus:outline-none focus:border-[#00e5ff]/50 transition-all font-mono tracking-wider w-40 focus:w-56"
                            />
                        </div>
                    )}

                    {!activeFile && (
                        <button onClick={handleCreateNote} className="px-3 py-1.5 bg-[#00e5ff]/10 hover:bg-[#00e5ff]/20 border border-[#00e5ff]/20 hover:border-[#00e5ff]/40 rounded-md text-[10px] font-mono text-[#00e5ff] transition-all flex items-center gap-1.5 uppercase tracking-wider font-bold shadow-[0_0_10px_rgba(0,229,255,0.1)]">
                            <Plus size={12} /> New Note
                        </button>
                    )}

                    {activeFile && !isEditing && (
                        <button onClick={() => setIsEditing(true)} className="px-3 py-1.5 bg-white/5 hover:bg-white/10 border border-white/10 rounded-md text-[10px] font-mono text-white/70 transition-all flex items-center gap-1.5 uppercase tracking-wider font-bold">
                            <Edit3 size={12} /> Edit
                        </button>
                    )}

                    {activeFile && isEditing && (
                        <button onClick={handleSaveNote} className="px-3 py-1.5 bg-[#00e5ff]/20 hover:bg-[#00e5ff]/30 border border-[#00e5ff]/40 rounded-md text-[10px] font-mono text-[#00e5ff] transition-all flex items-center gap-1.5 uppercase tracking-wider font-bold">
                            <Check size={12} /> Save
                        </button>
                    )}

                    {/* Expand/Collapse */}
                    {toggleExpand && (
                        <>
                            <div className="w-px h-4 bg-white/10 mx-1"></div>
                            <button
                                onClick={toggleExpand}
                                className={`p-1.5 rounded-md border text-white/40 hover:text-white transition-all ${isExpanded ? 'bg-[#00e5ff]/10 border-[#00e5ff]/30 text-[#00e5ff]' : 'bg-transparent border-transparent hover:bg-white/5'}`}
                                title={isExpanded ? "Collapse" : "Expand"}
                            >
                                {isExpanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                            </button>
                        </>
                    )}
                </div>
            </div>

            {/* Main Area */}
            <div className="flex-1 overflow-hidden relative z-10 flex flex-col">
                {!activeFile ? (
                    /* -- Grid View -- */
                    <div className="flex-1 overflow-y-auto px-6 py-6 
                        [&::-webkit-scrollbar]:w-[3px]
                        [&::-webkit-scrollbar-track]:bg-transparent
                        [&::-webkit-scrollbar-thumb]:bg-white/10
                        [&::-webkit-scrollbar-thumb]:rounded-full
                        hover:[&::-webkit-scrollbar-thumb]:bg-white/20">

                        {filteredFiles.length === 0 && !isLoading ? (
                            <div className="h-full flex flex-col items-center justify-center opacity-60 select-none">
                                <FileText size={48} className="text-[#00e5ff]/30 mb-4 drop-shadow-[0_0_15px_rgba(0,229,255,0.2)]" />
                                <h3 className="text-sm font-mono tracking-widest uppercase text-white/50">Terminal Empty</h3>
                                <p className="text-[10px] font-mono text-white/30 mt-2">Initialize a new note to start data logging.</p>
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 pb-12">
                                {filteredFiles.map((file) => (
                                    <div
                                        key={file.path}
                                        className="group relative flex flex-col rounded-xl border border-white/[0.06] bg-black/40 hover:bg-[#0c161f] hover:border-[#00e5ff]/30 cursor-pointer transition-all duration-300 shadow-[inset_0_0_20px_rgba(0,0,0,0.5)] overflow-hidden min-h-[14rem]"
                                        onClick={() => handleOpenNote(file)}
                                    >
                                        <div className="p-5 flex-1 flex flex-col">
                                            <div className="flex justify-between items-start mb-2">
                                                <h3 className="text-xs font-bold text-white/90 uppercase tracking-widest truncate max-w-[80%] drop-shadow-md">
                                                    {file.name}
                                                </h3>
                                                <button
                                                    onClick={(e) => { e.stopPropagation(); setShowDeleteConfirm(file.path); }}
                                                    className="opacity-0 group-hover:opacity-100 p-1.5 -m-1.5 text-white/20 hover:text-red-400 hover:bg-red-400/10 rounded-md transition-all"
                                                >
                                                    <Trash2 size={12} />
                                                </button>
                                            </div>
                                            <p className="text-[11px] text-white/40 font-light leading-relaxed line-clamp-4 break-words">
                                                {file.preview || 'No content...'}
                                            </p>
                                        </div>
                                        <div className="px-4 py-2 bg-black/60 border-t border-white/[0.04] flex items-center justify-between mt-auto">
                                            <div className="flex items-center gap-1.5 text-[#00e5ff]/40">
                                                <Clock size={10} />
                                                <span className="text-[9px] font-mono">REC</span>
                                            </div>
                                            <span className="text-[8px] font-mono text-white/20 uppercase tracking-widest px-1.5 py-0.5 rounded border border-white/10">.MD LOG</span>
                                        </div>

                                        {/* Delete Confirmation Overlay */}
                                        {showDeleteConfirm === file.path && (
                                            <div className="absolute inset-0 bg-red-950/90 text-white flex flex-col items-center justify-center p-4 z-20 backdrop-blur-md">
                                                <span className="text-xs font-bold uppercase tracking-widest mb-4 text-red-300">Confirm Deletion</span>
                                                <div className="flex gap-3">
                                                    <button onClick={(e) => { e.stopPropagation(); handleDelete(file); }} className="px-3 py-1.5 bg-red-600 hover:bg-red-500 rounded text-[10px] font-bold tracking-wider">DELETE</button>
                                                    <button onClick={(e) => { e.stopPropagation(); setShowDeleteConfirm(null); }} className="px-3 py-1.5 border border-white/20 hover:bg-white/10 rounded text-[10px] font-bold tracking-wider text-white/60">CANCEL</button>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                ) : (
                    /* -- Reader/Editor View -- */
                    <div className="flex-1 flex flex-col bg-black/20 relative z-10 w-full h-full overflow-hidden">
                        {isEditing && (
                            <div className="w-full bg-[#080d12] border-b border-[#00e5ff]/10 px-8 py-3 flex items-center shadow-md z-20">
                                <input
                                    type="text"
                                    value={editTitle}
                                    onChange={(e) => setEditTitle(e.target.value)}
                                    className="bg-transparent text-lg font-bold text-white/90 placeholder-white/30 focus:outline-none w-full tracking-wider"
                                    placeholder="Note Title..."
                                />
                            </div>
                        )}
                        
                        <div className="flex-1 relative overflow-hidden flex flex-col w-full mx-auto">
                            {isEditing ? (
                                <textarea
                                    value={editContent}
                                    onChange={(e) => setEditContent(e.target.value)}
                                    className="flex-1 w-full h-full bg-[#0b141b]/50 backdrop-blur-lg text-[#00e5ff]/90 px-8 pt-6 pb-32 font-mono text-[13px] leading-loose resize-none focus:outline-none placeholder-[#00e5ff]/30 custom-scrollbar shadow-inner selection:bg-[#00e5ff]/20"
                                    spellCheck={false}
                                    placeholder="// Begin transmission..."
                                />
                            ) : (
                                <div className="flex-1 overflow-y-auto w-full h-full 
                                    [&::-webkit-scrollbar]:w-[4px]
                                    [&::-webkit-scrollbar-track]:bg-transparent
                                    [&::-webkit-scrollbar-thumb]:bg-[#00e5ff]/20
                                    [&::-webkit-scrollbar-thumb]:rounded-full
                                    hover:[&::-webkit-scrollbar-thumb]:bg-[#00e5ff]/40">
                                    <div className="max-w-4xl mx-auto px-8 w-full">
                                        {!isEditing && (
                                            <div className="pt-8 pb-2">
                                                <h1 className="text-3xl font-extrabold text-white tracking-widest uppercase break-words drop-shadow-lg">{activeFile.name}</h1>
                                                <div className="w-16 h-1 mt-4 bg-gradient-to-r from-[#00e5ff] to-transparent"></div>
                                            </div>
                                        )}
                                        {renderMarkdown(activeFile.content || '')}
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default MarkdownWorkspace;
