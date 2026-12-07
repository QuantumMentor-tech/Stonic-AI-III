import React, { useState } from 'react';
import { Plus, Trash2, Edit3, Save, X, Search } from 'lucide-react';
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

const NotesSection: React.FC<NotesSectionProps> = ({ notes, onSaveNote, onDeleteNote }) => {
    const [isEditing, setIsEditing] = useState(false);
    const [currentNote, setCurrentNote] = useState<Note | null>(null);
    const [searchQuery, setSearchQuery] = useState('');

    const { playClick } = useAudio();


    const colors = ['bg-j-cyan/10', 'bg-purple-500/10', 'bg-amber-500/10', 'bg-emerald-500/10', 'bg-rose-500/10'];

    const handleCreateNew = () => {
        playClick();
        const newNote: Note = {

            id: Date.now().toString(),
            title: 'New Note',
            content: '',
            timestamp: Date.now(),
            color: colors[Math.floor(Math.random() * colors.length)]
        };
        setCurrentNote(newNote);
        setIsEditing(true);
    };

    const handleEdit = (note: Note) => {
        playClick();
        setCurrentNote(note);
        setIsEditing(true);
    };


    const handleSave = () => {
        playClick();
        if (currentNote) {

            onSaveNote(currentNote);
            setIsEditing(false);
            setCurrentNote(null);
        }
    };

    const filteredNotes = notes.filter(n =>
        n.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        n.content.toLowerCase().includes(searchQuery.toLowerCase())
    );

    return (
        <div className="flex-1 flex flex-col h-full animate-appFadeIn">
            <div className="flex justify-between items-center mb-6">
                <div>
                    <h2 className="text-2xl font-bold tracking-tight text-white mb-1">My Notes</h2>
                    <p className="text-j-text-muted text-xs uppercase tracking-widest">Internal Knowledge Base</p>
                </div>
                <button
                    onClick={handleCreateNew}
                    className="flex items-center gap-2 bg-j-cyan/10 hover:bg-j-cyan/20 text-j-cyan px-4 py-2 rounded-xl border border-j-cyan/30 transition-all shadow-lg shadow-j-cyan/10"
                >
                    <Plus size={18} />
                    <span className="font-medium">New Note</span>
                </button>
            </div>

            {/* Search Bar */}
            <div className="relative mb-6">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-j-text-muted" size={18} />
                <input
                    type="text"
                    placeholder="Search notes..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full bg-white/[0.03] border border-white/[0.1] rounded-2xl py-3 pl-12 pr-4 text-sm focus:outline-none focus:border-j-cyan/50 focus:bg-white/[0.05] transition-all"
                />
            </div>

            {/* Grid of Notes */}
            <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {filteredNotes.length > 0 ? filteredNotes.map((note) => (
                        <div
                            key={note.id}
                            className={`group relative p-5 rounded-3xl border border-white/[0.08] backdrop-blur-md transition-all hover:scale-[1.02] hover:border-white/[0.2] ${note.color || 'bg-white/[0.03]'} cursor-pointer`}
                            onClick={() => handleEdit(note)}
                        >
                            <div className="flex justify-between items-start mb-3">
                                <h3 className="font-semibold text-lg text-white/90 truncate pr-8">{note.title || 'Untitled'}</h3>
                                <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                    <button
                                        onClick={(e) => { e.stopPropagation(); playClick(); onDeleteNote(note.id); }}
                                        className="p-1.5 hover:bg-rose-500/20 text-rose-400 rounded-lg transition-colors"
                                    >

                                        <Trash2 size={14} />
                                    </button>
                                </div>
                            </div>
                            <p className="text-j-text-muted text-sm line-clamp-4 font-light leading-relaxed">
                                {note.content || 'Click to add content...'}
                            </p>
                            <div className="mt-4 pt-4 border-t border-white/[0.05] flex justify-between items-center">
                                <span className="text-[10px] text-white/20 font-mono">
                                    {new Date(note.timestamp).toLocaleDateString()}
                                </span>
                                <Edit3 size={12} className="text-white/20" />
                            </div>
                        </div>
                    )) : (
                        <div className="col-span-full py-20 flex flex-col items-center justify-center text-j-text-muted opacity-40">
                            <Plus size={48} className="mb-4" />
                            <p className="text-lg">No notes found. Create your first one!</p>
                        </div>
                    )}
                </div>
            </div>

            {/* Editor Modal */}
            {isEditing && currentNote && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 backdrop-blur-sm bg-black/40">
                    <div className="bg-[#0A1218] w-full max-w-2xl rounded-[40px] border border-white/[0.1] shadow-2xl flex flex-col overflow-hidden max-h-[80vh]">
                        <div className="p-6 border-b border-white/[0.05] flex justify-between items-center bg-white/[0.02]">
                            <div className="flex-1">
                                <input
                                    value={currentNote.title}
                                    onChange={(e) => setCurrentNote({ ...currentNote, title: e.target.value })}
                                    className="bg-transparent text-2xl font-bold border-none focus:outline-none w-full text-white placeholder:opacity-20"
                                    placeholder="Note Title"
                                />
                            </div>
                            <div className="flex gap-3">
                                <button
                                    onClick={handleSave}
                                    className="p-2.5 bg-j-cyan/10 hover:bg-j-cyan/20 text-j-cyan rounded-2xl transition-all border border-j-cyan/30"
                                >
                                    <Save size={20} />
                                </button>
                                <button
                                    onClick={() => { playClick(); setIsEditing(false); }}
                                    className="p-2.5 bg-white/5 hover:bg-white/10 text-white/50 rounded-2xl transition-all border border-white/10"
                                >

                                    <X size={20} />
                                </button>
                            </div>
                        </div>
                        <div className="flex-1 p-8">
                            <textarea
                                value={currentNote.content}
                                onChange={(e) => setCurrentNote({ ...currentNote, content: e.target.value })}
                                className="w-full h-full bg-transparent border-none focus:outline-none resize-none text-j-text-secondary text-lg leading-relaxed placeholder:opacity-10"
                                placeholder="Start writing something brilliant..."
                                autoFocus
                            />
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default NotesSection;
