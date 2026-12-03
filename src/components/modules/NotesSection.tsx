import React, { useState } from 'react';
import { Plus, Trash2, Edit3, Save, X, Search, FileText } from 'lucide-react';
import { useAudio } from '../../hooks/useAudio';

interface Note {
    id: string;
    title: string;
    content: string;
    timestamp: number;
    color?: string;
}

interface NotesSectionProps {
    notes: Note[];
    onSaveNote: (note: Note) => void;
    onDeleteNote: (id: string) => void;
}

const ACCENT_COLORS = [
    { dot: 'bg-j-cyan',        border: 'border-j-cyan/20',       glow: 'shadow-j-cyan/10' },
    { dot: 'bg-purple-400',    border: 'border-purple-400/20',   glow: 'shadow-purple-400/10' },
    { dot: 'bg-amber-400',     border: 'border-amber-400/20',    glow: 'shadow-amber-400/10' },
    { dot: 'bg-emerald-400',   border: 'border-emerald-400/20',  glow: 'shadow-emerald-400/10' },
    { dot: 'bg-rose-400',      border: 'border-rose-400/20',     glow: 'shadow-rose-400/10' },
];

function getAccent(note: Note, index: number) {
    const idx = index % ACCENT_COLORS.length;
    return ACCENT_COLORS[idx];
}

function formatDate(ts: number) {
    const d = new Date(ts);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

const NotesSection: React.FC<NotesSectionProps> = ({ notes, onSaveNote, onDeleteNote }) => {
    const [isEditing, setIsEditing] = useState(false);
    const [currentNote, setCurrentNote] = useState<Note | null>(null);
    const [searchQuery, setSearchQuery] = useState('');
    const { playClick } = useAudio();

    const colorPool = ['bg-j-cyan/5', 'bg-purple-500/5', 'bg-amber-500/5', 'bg-emerald-500/5', 'bg-rose-500/5'];

    const handleCreateNew = () => {
        playClick();
        const newNote: Note = {
            id: Date.now().toString(),
            title: '',
            content: '',
            timestamp: Date.now(),
            color: colorPool[Math.floor(Math.random() * colorPool.length)],
        };
        setCurrentNote(newNote);
        setIsEditing(true);
    };

    const handleEdit = (note: Note) => {
        playClick();
        setCurrentNote({ ...note });
        setIsEditing(true);
    };

    const handleSave = () => {
        if (currentNote) onSaveNote(currentNote);
    };

    const handleBack = () => {
        playClick();
        handleSave();
        setIsEditing(false);
        setCurrentNote(null);
    };

    const filteredNotes = notes.filter(n =>
        (n.title || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (n.content || '').toLowerCase().includes(searchQuery.toLowerCase())
    );

    // ── EDITOR VIEW ──────────────────────────────────────────────────────────
    if (isEditing && currentNote) {
        return (
            <div className="absolute inset-0 z-50 bg-[#080e14] flex flex-col">
                {/* Header */}
                <div className="h-14 border-b border-white/[0.05] flex items-center justify-between px-5 shrink-0">
                    <button
                        onClick={handleBack}
                        className="flex items-center gap-2 text-white/40 hover:text-white/80 transition-colors"
                    >
                        <X size={17} />
                        <span className="text-xs tracking-widest uppercase font-semibold">Back</span>
                    </button>
                    <div className="flex items-center gap-3">
                        <span className="text-[10px] text-white/20 font-mono tracking-widest">
                            {currentNote.content.length} chars
                        </span>
                        <button
                            onClick={() => { playClick(); handleSave(); }}
                            className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full bg-j-cyan/10 text-j-cyan hover:bg-j-cyan/20 transition-all"
                        >
                            <Save size={13} /> Save
                        </button>
                    </div>
                </div>

                {/* Editor */}
                <div className="flex-1 overflow-y-auto custom-scrollbar">
                    <div className="max-w-full py-8 px-6 flex flex-col gap-4">
                        <input
                            type="text"
                            value={currentNote.title}
                            onChange={e => setCurrentNote({ ...currentNote, title: e.target.value })}
                            placeholder="Note title..."
                            className="w-full bg-transparent text-2xl font-bold text-white/90 placeholder:text-white/15 border-none outline-none focus:ring-0"
                        />
                        <div className="text-[11px] text-white/20 font-mono border-b border-white/[0.05] pb-4">
                            {formatDate(currentNote.timestamp)}
                        </div>
                        <textarea
                            value={currentNote.content}
                            onChange={e => setCurrentNote({ ...currentNote, content: e.target.value })}
                            placeholder="Write your thoughts..."
                            className="w-full bg-transparent text-sm leading-relaxed text-white/75 placeholder:text-white/15 border-none outline-none focus:ring-0 resize-none min-h-[55vh]"
                            autoFocus
                        />
                    </div>
                </div>
            </div>
        );
    }

    // ── LIST VIEW ─────────────────────────────────────────────────────────────
    return (
        <div className="flex flex-col h-full">

            {/* ── Header ── */}
            <div className="flex items-center justify-between px-4 pt-3 pb-3 shrink-0">
                <div className="flex items-center gap-2">
                    <FileText size={15} className="text-white/30" />
                    <span className="text-sm font-semibold text-white/70 tracking-wide">Notes</span>
                    {notes.length > 0 && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-white/5 text-white/30">
                            {notes.length}
                        </span>
                    )}
                </div>
                <button
                    onClick={handleCreateNew}
                    className="flex items-center gap-1.5 text-[11px] font-semibold px-3 py-1.5 rounded-full bg-j-cyan/10 text-j-cyan hover:bg-j-cyan/20 border border-j-cyan/20 transition-all"
                >
                    <Plus size={13} />
                    New
                </button>
            </div>

            {/* ── Search ── */}
            <div className="px-4 pb-3 shrink-0">
                <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-white/25" size={13} />
                    <input
                        type="text"
                        placeholder="Search notes..."
                        value={searchQuery}
                        onChange={e => setSearchQuery(e.target.value)}
                        className="w-full bg-white/[0.03] border border-white/[0.06] rounded-xl py-2 pl-9 pr-3 text-xs text-white/70 focus:outline-none focus:border-white/[0.12] transition-all placeholder:text-white/20"
                    />
                </div>
            </div>

            {/* ── Notes Grid ── */}
            <div className="flex-1 overflow-y-auto px-4 pb-4 custom-scrollbar">
                {filteredNotes.length > 0 ? (
                    <div className="grid grid-cols-2 gap-2.5">
                        {filteredNotes.map((note, idx) => {
                            const accent = getAccent(note, idx);
                            const preview = (note.content || '').trim();
                            return (
                                <div
                                    key={note.id}
                                    onClick={() => handleEdit(note)}
                                    className={`group relative flex flex-col gap-2 p-3.5 rounded-2xl bg-[#0d1520] border ${accent.border} hover:bg-[#111c27] transition-all duration-200 cursor-pointer shadow-lg ${accent.glow}`}
                                >
                                    {/* Top row: dot + delete */}
                                    <div className="flex items-center justify-between">
                                        <div className={`w-1.5 h-1.5 rounded-full ${accent.dot} opacity-70`} />
                                        <button
                                            onClick={e => { e.stopPropagation(); playClick(); onDeleteNote(note.id); }}
                                            className="opacity-0 group-hover:opacity-100 p-1 rounded-full hover:bg-rose-500/10 text-rose-400/50 hover:text-rose-400 transition-all"
                                        >
                                            <Trash2 size={12} />
                                        </button>
                                    </div>

                                    {/* Title */}
                                    <h3 className="text-xs font-semibold text-white/85 leading-snug line-clamp-2 min-h-[2rem]">
                                        {note.title || <span className="text-white/25 italic font-normal">Untitled</span>}
                                    </h3>

                                    {/* Preview */}
                                    {preview && (
                                        <p className="text-[11px] text-white/35 leading-relaxed line-clamp-3 flex-1">
                                            {preview}
                                        </p>
                                    )}

                                    {/* Date */}
                                    <div className="text-[10px] text-white/20 font-mono mt-auto pt-1 border-t border-white/[0.04]">
                                        {formatDate(note.timestamp)}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                ) : (
                    <div className="flex flex-col items-center justify-center h-48 gap-3 text-white/20">
                        <div className="w-12 h-12 rounded-2xl bg-white/[0.03] flex items-center justify-center">
                            <Edit3 size={20} className="opacity-40" />
                        </div>
                        <p className="text-xs font-medium">
                            {searchQuery ? 'No notes match your search' : 'No notes yet'}
                        </p>
                        {!searchQuery && (
                            <button
                                onClick={handleCreateNew}
                                className="text-[11px] text-j-cyan hover:underline underline-offset-2"
                            >
                                Create your first note
                            </button>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
};

export default NotesSection;
