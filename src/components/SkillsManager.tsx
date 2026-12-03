import React, { useState, useEffect, useCallback } from 'react';
import { Plus, Trash2, X, Search, ChevronLeft, Zap } from 'lucide-react';

interface Skill {
    name: string;
    description: string;
    author: string;
    version: string;
    tags: string[];
    enabled: boolean;
    folderName: string;
    filePath: string;
    isCore?: boolean;
}

interface SkillsManagerProps {
    isOpen: boolean;
    onClose: () => void;
}

const SkillsManager: React.FC<SkillsManagerProps> = ({ isOpen, onClose }) => {
    const [skills, setSkills] = useState<Skill[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedSkill, setSelectedSkill] = useState<Skill | null>(null);
    const [isCreating, setIsCreating] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [deleteConfirm, setDeleteConfirm] = useState(false);

    const [formName, setFormName] = useState('');
    const [formDescription, setFormDescription] = useState('');
    const [formContent, setFormContent] = useState('');

    const electronAPI = (window as any).electronAPI;

    const fetchSkills = useCallback(async () => {
        setIsLoading(true);
        try {
            const result = await electronAPI.invoke('skills-get-all');
            if (result?.skills) setSkills(result.skills);
        } catch (e) { console.error('Failed to fetch skills:', e); }
        setIsLoading(false);
    }, [electronAPI]);

    useEffect(() => {
        if (isOpen) {
            fetchSkills();
        } else {
            setSearchQuery('');
            resetForm();
        }
    }, [isOpen, fetchSkills]);

    const handleToggle = async (skill: Skill, e: React.MouseEvent) => {
        e.stopPropagation();
        try {
            await electronAPI.invoke('skills-toggle', { folderName: skill.folderName, enabled: !skill.enabled, isCore: skill.isCore });
            setSkills(prev => prev.map(s => s.folderName === skill.folderName ? { ...s, enabled: !s.enabled } : s));
            if (selectedSkill?.folderName === skill.folderName) {
                setSelectedSkill(prev => prev ? { ...prev, enabled: !prev.enabled } : prev);
            }
        } catch (e) { console.error('Toggle failed:', e); }
    };

    const handleDelete = async () => {
        if (!selectedSkill) return;
        try {
            await electronAPI.invoke('skills-delete', { folderName: selectedSkill.folderName, isCore: selectedSkill.isCore });
            setSkills(prev => prev.filter(s => s.folderName !== selectedSkill.folderName));
            resetForm();
        } catch (e) { console.error('Delete failed:', e); }
    };

    const handleSave = async () => {
        if (!formName.trim() || !formDescription.trim() || isSaving) return;
        setIsSaving(true);
        try {
            const result = await electronAPI.invoke('skills-save', {
                name: formName.trim(),
                description: formDescription.trim(),
                author: selectedSkill?.author || 'Stonic AI',
                version: selectedSkill?.version || '1.0.0',
                tags: selectedSkill?.tags || [],
                content: formContent.trim(),
                folderName: selectedSkill?.folderName || undefined,
                isCore: selectedSkill?.isCore,
            });
            if (result?.success) {
                await fetchSkills();
                resetForm();
            }
        } catch (e) { console.error('Save failed:', e); }
        setIsSaving(false);
    };

    const handleSelectSkill = async (skill: Skill) => {
        setDeleteConfirm(false);
        setIsCreating(false);
        try {
            const result = await electronAPI.invoke('skills-load-content', { skillName: skill.name });
            setSelectedSkill(skill);
            setFormName(skill.name);
            setFormDescription(skill.description);
            setFormContent(result?.content || '');
        } catch (e) { console.error('Failed to load skill:', e); }
    };

    const handleCreateNew = () => {
        setIsCreating(true);
        setSelectedSkill(null);
        setFormName('');
        setFormDescription('');
        setFormContent('');
        setDeleteConfirm(false);
    };

    const resetForm = () => {
        setIsCreating(false);
        setSelectedSkill(null);
        setFormName('');
        setFormDescription('');
        setFormContent('');
        setDeleteConfirm(false);
    };

    const filteredSkills = skills.filter(s =>
        s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.description.toLowerCase().includes(searchQuery.toLowerCase())
    );

    const isEditorOpen = selectedSkill !== null || isCreating;
    const canSave = formName.trim().length > 0 && formDescription.trim().length > 0;

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 pb-20">
            {/* Backdrop */}
            <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />

            {/* Modal */}
            <div className="relative w-full max-w-2xl h-[82vh] bg-[#0a0a0a] rounded-2xl border border-white/8 shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">

                {!isEditorOpen ? (
                    /* ─────────────────── LIBRARY VIEW ─────────────────── */
                    <>
                        {/* Header */}
                        <div className="flex items-center justify-between px-6 pt-6 pb-4 shrink-0">
                            <div>
                                <h2 className="text-[17px] font-semibold text-white tracking-tight">Skills</h2>
                                <p className="text-white/35 text-[12px] mt-0.5">Teach your AI agent custom workflows</p>
                            </div>
                            <button onClick={onClose} className="p-1.5 hover:bg-white/6 text-white/35 hover:text-white/70 rounded-lg transition-colors">
                                <X size={17} />
                            </button>
                        </div>

                        {/* Search + New */}
                        <div className="flex items-center gap-2 px-6 pb-4 shrink-0">
                            <div className="relative flex-1">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-white/25" size={14} />
                                <input
                                    type="text"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    placeholder="Search skills..."
                                    className="w-full bg-[#111] border border-white/8 rounded-xl pl-9 pr-3 py-2.5 text-[13px] text-white placeholder:text-white/25 focus:outline-none focus:border-white/20 transition-colors"
                                />
                            </div>
                            <button
                                onClick={handleCreateNew}
                                className="flex items-center gap-1.5 px-4 py-2.5 bg-white text-black text-[13px] font-semibold rounded-xl hover:bg-white/90 transition-colors shrink-0"
                            >
                                <Plus size={14} strokeWidth={2.5} />
                                New Skill
                            </button>
                        </div>

                        {/* Divider */}
                        <div className="h-px bg-white/6 mx-6 shrink-0" />

                        {/* Skills List */}
                        <div className="flex-1 overflow-y-auto px-6 py-3 scrollbar-thin">
                            {isLoading ? (
                                <div className="py-16 text-center text-white/20 text-[12px]">Loading...</div>
                            ) : filteredSkills.length === 0 ? (
                                <div className="py-20 flex flex-col items-center justify-center text-center">
                                    <div className="w-10 h-10 rounded-xl bg-white/4 border border-white/8 flex items-center justify-center mb-4">
                                        <Zap size={18} className="text-white/20" />
                                    </div>
                                    <p className="text-white/40 text-[13px] font-medium mb-1">
                                        {searchQuery ? 'No skills match your search' : 'No skills yet'}
                                    </p>
                                    <p className="text-white/20 text-[12px] mb-5">
                                        {searchQuery ? 'Try a different keyword' : 'Create your first skill to get started'}
                                    </p>
                                    {!searchQuery && (
                                        <button
                                            onClick={handleCreateNew}
                                            className="text-white/50 hover:text-white text-[12px] font-medium flex items-center gap-1.5 transition-colors"
                                        >
                                            <Plus size={13} /> Create Skill
                                        </button>
                                    )}
                                </div>
                            ) : (
                                <div className="space-y-1 py-1">
                                    {filteredSkills.map(skill => (
                                        <div
                                            key={skill.folderName}
                                            onClick={() => handleSelectSkill(skill)}
                                            className="group flex items-center gap-4 px-4 py-3.5 rounded-xl hover:bg-white/4 cursor-pointer transition-colors"
                                        >
                                            {/* Status dot */}
                                            <div className={`w-2 h-2 rounded-full shrink-0 transition-all ${skill.enabled ? 'bg-emerald-400' : 'bg-white/15'}`} />

                                            {/* Name + Description */}
                                            <div className="flex-1 min-w-0">
                                                <p className="text-[13px] font-medium text-white/85 truncate group-hover:text-white transition-colors">
                                                    {skill.name}
                                                </p>
                                                {skill.description && (
                                                    <p className="text-[12px] text-white/30 truncate mt-0.5">
                                                        {skill.description}
                                                    </p>
                                                )}
                                            </div>

                                            {/* Toggle */}
                                            <button
                                                onClick={(e) => handleToggle(skill, e)}
                                                disabled={skill.isCore}
                                                title={skill.isCore ? 'Built-in skill' : skill.enabled ? 'Click to disable' : 'Click to enable'}
                                                className={`shrink-0 w-9 h-5 rounded-full border transition-all relative ${
                                                    skill.enabled
                                                        ? 'bg-emerald-500/20 border-emerald-500/40'
                                                        : 'bg-white/4 border-white/10 hover:border-white/20'
                                                } ${skill.isCore ? 'cursor-default opacity-40' : 'cursor-pointer'}`}
                                            >
                                                <span className={`absolute top-0.5 w-3.5 h-3.5 rounded-full transition-all ${
                                                    skill.enabled ? 'left-[18px] bg-emerald-400' : 'left-0.5 bg-white/30'
                                                }`} />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </>
                ) : (
                    /* ─────────────────── EDITOR VIEW ─────────────────── */
                    <>
                        {/* Header */}
                        <div className="flex items-center justify-between px-6 pt-6 pb-5 shrink-0">
                            <button
                                onClick={resetForm}
                                className="flex items-center gap-1.5 text-white/35 hover:text-white/70 text-[13px] transition-colors"
                            >
                                <ChevronLeft size={15} />
                                Skills
                            </button>
                            <div className="flex items-center gap-2">
                                {!isCreating && selectedSkill && !selectedSkill.isCore && (
                                    deleteConfirm ? (
                                        <div className="flex items-center gap-2">
                                            <span className="text-[12px] text-white/40">Delete this skill?</span>
                                            <button
                                                onClick={handleDelete}
                                                className="text-[12px] text-red-400 hover:text-red-300 font-medium transition-colors"
                                            >
                                                Delete
                                            </button>
                                            <button
                                                onClick={() => setDeleteConfirm(false)}
                                                className="text-[12px] text-white/30 hover:text-white/60 transition-colors"
                                            >
                                                Cancel
                                            </button>
                                        </div>
                                    ) : (
                                        <button
                                            onClick={() => setDeleteConfirm(true)}
                                            className="p-1.5 text-white/20 hover:text-red-400 hover:bg-red-500/8 rounded-lg transition-colors"
                                            title="Delete skill"
                                        >
                                            <Trash2 size={15} />
                                        </button>
                                    )
                                )}
                                <button onClick={onClose} className="p-1.5 hover:bg-white/6 text-white/35 hover:text-white/70 rounded-lg transition-colors">
                                    <X size={17} />
                                </button>
                            </div>
                        </div>

                        {/* Form */}
                        <div className="flex-1 overflow-y-auto px-6 pb-6 scrollbar-thin">
                            <div className="space-y-5">

                                {/* Skill Name */}
                                <div>
                                    <label className="block text-[11px] font-medium text-white/40 uppercase tracking-wider mb-2">
                                        Skill Name <span className="text-red-400 normal-case tracking-normal">*</span>
                                    </label>
                                    <input
                                        type="text"
                                        value={formName}
                                        onChange={(e) => setFormName(e.target.value)}
                                        placeholder="e.g. Write Weekly Report"
                                        autoFocus={isCreating}
                                        className="w-full bg-[#111] border border-white/8 rounded-xl px-4 py-3 text-[14px] font-medium text-white placeholder:text-white/20 focus:outline-none focus:border-white/20 transition-colors"
                                    />
                                </div>

                                {/* Description */}
                                <div>
                                    <label className="block text-[11px] font-medium text-white/40 uppercase tracking-wider mb-2">
                                        Description <span className="text-red-400 normal-case tracking-normal">*</span>
                                    </label>
                                    <textarea
                                        value={formDescription}
                                        onChange={(e) => setFormDescription(e.target.value)}
                                        placeholder="What does this skill do? The AI uses this to decide when to activate it."
                                        rows={2}
                                        className="w-full bg-[#111] border border-white/8 rounded-xl px-4 py-3 text-[13px] text-white placeholder:text-white/20 focus:outline-none focus:border-white/20 transition-colors resize-none"
                                    />
                                </div>

                                {/* Divider */}
                                <div className="h-px bg-white/6" />

                                {/* Instructions */}
                                <div>
                                    <div className="flex items-center justify-between mb-2">
                                        <label className="text-[11px] font-medium text-white/40 uppercase tracking-wider">
                                            Instructions
                                        </label>
                                        <span className="text-[11px] text-white/20">Markdown supported</span>
                                    </div>
                                    <textarea
                                        value={formContent}
                                        onChange={(e) => setFormContent(e.target.value)}
                                        placeholder={"Write the step-by-step instructions the AI should follow.\n\nExample:\n1. Ask the user for the report period.\n2. Summarize key metrics.\n3. Write a professional summary in English."}
                                        className="w-full min-h-[320px] bg-[#111] border border-white/8 rounded-xl px-4 py-3 text-[13px] text-white placeholder:text-white/20 focus:outline-none focus:border-white/20 transition-colors resize-y font-mono leading-relaxed"
                                        spellCheck={false}
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Footer */}
                        <div className="shrink-0 px-6 py-4 border-t border-white/6 flex items-center justify-between">
                            <div>
                                {!isCreating && selectedSkill && (
                                    <button
                                        onClick={(e) => handleToggle(selectedSkill, e)}
                                        disabled={selectedSkill.isCore}
                                        className={`flex items-center gap-2 text-[12px] font-medium transition-colors ${
                                            selectedSkill.enabled
                                                ? 'text-emerald-400 hover:text-emerald-300'
                                                : 'text-white/30 hover:text-white/60'
                                        } ${selectedSkill.isCore ? 'cursor-default opacity-50' : ''}`}
                                    >
                                        <span className={`w-1.5 h-1.5 rounded-full ${selectedSkill.enabled ? 'bg-emerald-400' : 'bg-white/20'}`} />
                                        {selectedSkill.enabled ? 'Active' : 'Disabled'}
                                        {!selectedSkill.isCore && <span className="text-white/20">· click to toggle</span>}
                                    </button>
                                )}
                            </div>
                            <div className="flex items-center gap-2">
                                <button
                                    onClick={resetForm}
                                    className="px-4 py-2 text-[13px] text-white/40 hover:text-white/70 transition-colors"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={handleSave}
                                    disabled={!canSave || isSaving}
                                    className="px-5 py-2 bg-white text-black text-[13px] font-semibold rounded-xl hover:bg-white/90 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                                >
                                    {isSaving ? 'Saving...' : isCreating ? 'Save Skill' : 'Save Changes'}
                                </button>
                            </div>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
};

export default SkillsManager;
