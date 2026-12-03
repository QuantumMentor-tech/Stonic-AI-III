import { useState, useEffect, useCallback } from 'react';

const electronAPI = (window as any).electronAPI;

/**
 * useMemoryVault
 * Manages: Memories, User Profile, Notes, Tasks, Imported Folders, Vault Path, Dashboard Settings
 * Fully standalone — no dependency on Voice AI or Chat Agent.
 */
export const useMemoryVault = () => {
    const [memories, setMemories] = useState<any[]>([]);
    const [userProfile, setUserProfile] = useState<any>({
        name: '',
        location: '',
        profession: '',
        bio: ''
    });
    const [newMemoryInput, setNewMemoryInput] = useState('');
    const [notes, setNotes] = useState<any[]>([]);
    const [tasks, setTasks] = useState<any[]>([]);
    const [importedFolders, setImportedFolders] = useState<{ name: string, path: string }[]>([]);
    const [vaultPath, setVaultPath] = useState<string>('');
    const [markdownNotesPath, setMarkdownNotesPath] = useState<string>('');
    const [editingFolderIdx, setEditingFolderIdx] = useState<number | null>(null);
    const [tempFolderName, setTempFolderName] = useState('');
    const [dashboardSettings, setDashboardSettings] = useState<any>({
        interests: ['Tech', 'Pakistan', 'Global Economy'],
        refreshInterval: 3600
    });

    // Load all vault data on mount
    useEffect(() => {
        electronAPI.invoke('load-memories').then(setMemories);

        electronAPI.invoke('load-user-profile').then((profile: any) => {
            if (profile && Object.keys(profile).length > 0) setUserProfile(profile);
        });

        electronAPI.invoke('load-dashboard-settings').then(setDashboardSettings);

        electronAPI.invoke('load-imported-folders').then((folders: any[]) => {
            if (folders) setImportedFolders(folders);
        });

        electronAPI.invoke('load-notes').then(setNotes);
        electronAPI.invoke('load-tasks').then(setTasks);

        const initNotesPath = async () => {
            const notesDir = await electronAPI.invoke('get-notes-path');
            setMarkdownNotesPath(notesDir);
        };
        initNotesPath();
    }, []);

    // --- Memory Operations ---
    const handleAddMemory = useCallback(async () => {
        if (!newMemoryInput.trim()) return;
        const newMemo = {
            id: Date.now().toString(),
            content: newMemoryInput.trim(),
            category: 'personal',
            timestamp: Date.now()
        };
        const updated = [newMemo, ...memories];
        setMemories(updated);
        await electronAPI.invoke('save-memories', updated);
        setNewMemoryInput('');
    }, [newMemoryInput, memories]);

    const handleDeleteMemory = useCallback(async (id: string) => {
        const updated = memories.filter(m => m.id !== id);
        setMemories(updated);
        await electronAPI.invoke('save-memories', updated);
    }, [memories]);

    const handleMemoriesUpdated = useCallback(async (updatedMemories: any[]) => {
        setMemories(updatedMemories);
        await electronAPI.invoke('save-memories', updatedMemories);
    }, []);

    // --- User Profile Operations ---
    const handleUpdateProfile = useCallback(async (field: string, value: string) => {
        const updated = { ...userProfile, [field]: value };
        setUserProfile(updated);
        await electronAPI.invoke('save-user-profile', updated);
    }, [userProfile]);

    // --- Notes Operations ---
    const handleSaveNote = useCallback(async (note: any) => {
        const updated = notes.find(n => n.id === note.id)
            ? notes.map(n => n.id === note.id ? note : n)
            : [note, ...notes];
        setNotes(updated);
        await electronAPI.invoke('save-notes', updated);
    }, [notes]);

    const handleDeleteNote = useCallback(async (id: string) => {
        const updated = notes.filter(n => n.id !== id);
        setNotes(updated);
        await electronAPI.invoke('save-notes', updated);
    }, [notes]);

    // --- Tasks Operations ---
    const handleSaveTasks = useCallback(async (updatedTasks: any[]) => {
        setTasks(updatedTasks);
        await electronAPI.invoke('save-tasks', updatedTasks);
    }, []);

    // --- Dashboard Settings ---
    const handleUpdateDashboardSettings = useCallback(async (settings: any) => {
        setDashboardSettings(settings);
        await electronAPI.invoke('save-dashboard-settings', settings);
    }, []);

    // --- Folder Vault Operations ---
    const handleImportFolder = useCallback(async () => {
        const result = await electronAPI.invoke('pick-folder');
        if (result) {
            const newFolders = [...importedFolders, result];
            setImportedFolders(newFolders);
            electronAPI.invoke('save-imported-folders', newFolders);
        }
    }, [importedFolders]);

    const handleOpenFolder = useCallback(async (folderPath: string) => {
        await electronAPI.invoke('system-open', { target: folderPath });
    }, []);

    const handleRemoveFolder = useCallback((idx: number) => {
        const newFolders = importedFolders.filter((_, i) => i !== idx);
        setImportedFolders(newFolders);
        electronAPI.invoke('save-imported-folders', newFolders);
    }, [importedFolders]);

    const handleStartRename = useCallback((idx: number, name: string) => {
        setEditingFolderIdx(idx);
        setTempFolderName(name);
    }, []);

    const handleFinishRename = useCallback(() => {
        if (editingFolderIdx !== null && tempFolderName.trim()) {
            const newFolders = [...importedFolders];
            newFolders[editingFolderIdx].name = tempFolderName;
            setImportedFolders(newFolders);
            electronAPI.invoke('save-imported-folders', newFolders);
        }
        setEditingFolderIdx(null);
    }, [editingFolderIdx, tempFolderName, importedFolders]);

    return {
        // Memory
        memories, setMemories,
        newMemoryInput, setNewMemoryInput,
        handleAddMemory, handleDeleteMemory, handleMemoriesUpdated,

        // User Profile
        userProfile, setUserProfile,
        handleUpdateProfile,

        // Notes
        notes, setNotes,
        handleSaveNote, handleDeleteNote,

        // Tasks
        tasks, setTasks,
        handleSaveTasks,

        // Dashboard Settings
        dashboardSettings, setDashboardSettings,
        handleUpdateDashboardSettings,

        // Folder Vault
        importedFolders, setImportedFolders,
        vaultPath, setVaultPath,
        markdownNotesPath,
        editingFolderIdx, setEditingFolderIdx,
        tempFolderName, setTempFolderName,
        handleImportFolder, handleOpenFolder, handleRemoveFolder,
        handleStartRename, handleFinishRename,
    };
};
