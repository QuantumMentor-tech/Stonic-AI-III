import React, { useState, useEffect } from 'react';
import { 
    CheckSquare, Square, Trash2, Plus, 
    ListTodo, GripVertical 
} from 'lucide-react';

interface Task {
    id: string;
    text: string;
    completed: boolean;
    timestamp: number;
}

interface TasksWorkspaceProps {
    tasks: Task[];
    handleSaveTasks: (tasks: Task[]) => void;
}

const TasksWorkspace: React.FC<TasksWorkspaceProps> = ({ tasks, handleSaveTasks }) => {
    const [inputValue, setInputValue] = useState('');
    const [localTasks, setLocalTasks] = useState<Task[]>([]);

    useEffect(() => {
        // Only update if they differ (to avoid ref churn)
        if (JSON.stringify(tasks) !== JSON.stringify(localTasks)) {
            setLocalTasks(tasks || []);
        }
    }, [tasks]);

    const saveChanges = (newTasks: Task[]) => {
        setLocalTasks(newTasks);
        handleSaveTasks(newTasks);
    };

    const handleAddTask = (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        const text = inputValue.trim();
        if (!text) return;

        const newTask: Task = {
            id: Date.now().toString() + Math.random().toString(36).substring(2, 9),
            text,
            completed: false,
            timestamp: Date.now(),
        };

        const updated = [newTask, ...localTasks];
        saveChanges(updated);
        setInputValue('');
    };

    const toggleTask = (id: string) => {
        const updated = localTasks.map(t => 
            t.id === id ? { ...t, completed: !t.completed } : t
        );
        saveChanges(updated);
    };

    const deleteTask = (id: string) => {
        const updated = localTasks.filter(t => t.id !== id);
        saveChanges(updated);
    };

    const completedCount = localTasks.filter(t => t.completed).length;
    const totalCount = localTasks.length;
    const progressPercent = totalCount === 0 ? 0 : (completedCount / totalCount) * 100;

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
            <div className="flex-none flex flex-col px-6 pt-5 pb-4 relative z-20 border-b border-white/[0.04]">
                <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-3">
                        <h2 className="text-[11px] font-mono text-[#00e5ff] tracking-widest uppercase font-bold flex items-center gap-2">
                            <ListTodo size={14} className="text-[#00e5ff]" />
                            Daily Task Operations
                        </h2>
                    </div>
                    {totalCount > 0 && (
                        <div className="text-[10px] font-mono text-[#00e5ff]/60 uppercase tracking-widest flex items-center gap-2">
                            <span>{completedCount} / {totalCount} Done</span>
                        </div>
                    )}
                </div>

                {/* Progress Bar */}
                {totalCount > 0 && (
                    <div className="w-full h-1 bg-black/50 rounded-full overflow-hidden mb-4 border border-white/5">
                        <div 
                            className="h-full bg-[#00e5ff] shadow-[0_0_10px_rgba(0,229,255,0.8)] transition-all duration-500 ease-out" 
                            style={{ width: `${progressPercent}%` }}
                        />
                    </div>
                )}

                {/* Input Area */}
                <form onSubmit={handleAddTask} className="flex gap-2 relative z-30 group/input">
                    <div className="relative flex-1">
                        <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none">
                            <Plus size={14} className="text-[#00e5ff]/50" />
                        </div>
                        <input
                            type="text"
                            value={inputValue}
                            onChange={(e) => setInputValue(e.target.value)}
                            placeholder="Initialize new task parameter..."
                            className="w-full bg-black/40 border border-[#00e5ff]/20 rounded-xl py-3 pl-9 pr-4 text-xs text-white placeholder-white/30 focus:outline-none focus:border-[#00e5ff]/60 focus:bg-black/60 transition-all font-mono shadow-inner"
                        />
                    </div>
                </form>
            </div>

            {/* Main Area: List */}
            <div className="flex-1 overflow-y-auto px-4 py-4 relative z-10
                [&::-webkit-scrollbar]:w-[3px]
                [&::-webkit-scrollbar-track]:bg-transparent
                [&::-webkit-scrollbar-thumb]:bg-white/10
                [&::-webkit-scrollbar-thumb]:rounded-full
                hover:[&::-webkit-scrollbar-thumb]:bg-white/20">

                {localTasks.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center opacity-60 select-none">
                        <CheckSquare size={48} className="text-[#00e5ff]/30 mb-4 drop-shadow-[0_0_15px_rgba(0,229,255,0.2)]" />
                        <h3 className="text-sm font-mono tracking-widest uppercase text-white/50">All Systems Nominal</h3>
                        <p className="text-[10px] font-mono text-white/30 mt-2">No active tasks detected.</p>
                    </div>
                ) : (
                    <div className="flex flex-col gap-2 pb-12">
                        {localTasks.map((task) => (
                            <div 
                                key={task.id}
                                onClick={() => toggleTask(task.id)}
                                className={`group flex items-center gap-3 p-3 rounded-lg border transition-all duration-300 cursor-pointer shadow-[inset_0_0_15px_rgba(0,0,0,0.5)]
                                    ${task.completed 
                                        ? 'bg-black/20 border-white/[0.02] opacity-50 hover:opacity-80' 
                                        : 'bg-[#0c161f] border-white/10 hover:border-[#00e5ff]/30 hover:bg-[#101b25]'}`
                                }
                            >
                                <button className="shrink-0 text-[#00e5ff] transition-all hover:scale-110 active:scale-95">
                                    {task.completed ? (
                                        <CheckSquare size={18} className="text-[#00e5ff]/70" />
                                    ) : (
                                        <Square size={18} className="text-[#00e5ff]/50 hover:text-[#00e5ff]" />
                                    )}
                                </button>
                                
                                <span className={`flex-1 text-xs font-mono transition-all duration-300 break-words
                                    ${task.completed ? 'text-white/40 line-through' : 'text-white/90'}`
                                }>
                                    {task.text}
                                </span>

                                <button 
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        deleteTask(task.id);
                                    }}
                                    className="shrink-0 opacity-0 group-hover:opacity-100 p-1.5 text-white/20 hover:text-red-400 hover:bg-red-400/10 rounded-md transition-all"
                                >
                                    <Trash2 size={14} />
                                </button>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
};

export default TasksWorkspace;
