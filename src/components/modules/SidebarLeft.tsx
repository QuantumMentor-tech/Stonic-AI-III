import {
    Camera, CameraOff, Monitor, MonitorOff, MessageSquare,
    Settings, Cpu, LayoutGrid, User, Briefcase,
    MoreHorizontal, Circle, Folder, Plus, Trash2, Brain, MapPin,
    Save, Edit2, X, ChevronLeft, Fingerprint, History
} from 'lucide-react';
import { useState, useEffect } from 'react';
import { useAudio } from '../../hooks/useAudio';
import { Chat } from '../../types';

interface SidebarLeftProps {
    currentWidth: number;
    isResizing: boolean;
    isCameraOn: boolean;
    isCameraLoading: boolean;
    isScreenSharing: boolean;
    isScreenLoading: boolean;
    videoRef: React.RefObject<HTMLVideoElement | null>;
    canvasRef: React.RefObject<HTMLCanvasElement | null>;
    toggleCamera: () => void;
    toggleScreenShare: () => void;
    onStartResizing: () => void;
    setIsSettingsModalOpen: (open: boolean) => void;
    setSettingsSection: (section: 'api' | 'guide') => void;
    setCenterView: (view: 'chat' | 'settings') => void;
    onNewChat: () => void;

    // Props for Memory & Profile
    memories: any[];
    userProfile: any;
    onUpdateProfile: (field: string, value: string) => void;
    onAddMemory: () => void;
    onDeleteMemory: (id: string) => void;
    newMemoryInput: string;
    setNewMemoryInput: (val: string) => void;
}

type ActivePanel = 'none' | 'profile' | 'memory';

const SidebarLeft: React.FC<SidebarLeftProps> = ({
    currentWidth,
    isResizing,
    isCameraOn,
    isCameraLoading,
    isScreenSharing,
    isScreenLoading,
    videoRef,
    canvasRef,
    toggleCamera,
    toggleScreenShare,
    onStartResizing,
    setIsSettingsModalOpen,
    setSettingsSection,
    setCenterView,
    onNewChat,
    memories,
    userProfile,
    onUpdateProfile,
    onAddMemory,
    onDeleteMemory,
    newMemoryInput,
    setNewMemoryInput
}) => {
    const { playClick } = useAudio();

    // UI State
    const [activePanel, setActivePanel] = useState<ActivePanel>('none');
    const [isEditingProfile, setIsEditingProfile] = useState(false);

    const isActive = isCameraOn || isScreenSharing;

    const navButtons = [
        { label: 'Chat', icon: <MessageSquare size={20} />, action: () => { setCenterView('chat'); } },
        { label: 'Guide', icon: <Settings size={20} />, action: () => { setSettingsSection('guide'); setIsSettingsModalOpen(true); } },
        { label: 'API Config', icon: <Cpu size={20} />, action: () => { setSettingsSection('api'); setIsSettingsModalOpen(true); } },
    ];

    // Helper to render the appropriate bottom content
    const renderBottomContent = () => {
        switch (activePanel) {
            case 'profile':
                return (
                    <div className="h-full flex flex-col animate-in slide-in-from-left-5 duration-300">
                        {/* Header */}
                        <div className="flex items-center justify-between mb-4">
                            <button
                                onClick={() => { playClick(); setActivePanel('none'); setIsEditingProfile(false); }}
                                className="p-2 hover:bg-white/10 rounded-xl text-white/50 hover:text-white transition-colors"
                            >
                                <ChevronLeft size={16} />
                            </button>
                            <span className="text-[11px] font-bold uppercase tracking-widest text-white/90">User Identity</span>
                            <button
                                onClick={() => { playClick(); setIsEditingProfile(!isEditingProfile); }}
                                className={`p-2 rounded-xl transition-all ${isEditingProfile ? 'bg-j-cyan text-black' : 'bg-white/5 hover:bg-white/10 text-white/40 hover:text-white'}`}
                            >
                                {isEditingProfile ? <Save size={14} /> : <Edit2 size={14} />}
                            </button>
                        </div>

                        {/* Profile Forms */}
                        <div className="flex-1 overflow-y-auto custom-scrollbar space-y-4 pr-1">
                            <div className="space-y-1">
                                <label className="text-[9px] uppercase font-bold text-white/30 pl-1">Name</label>
                                {isEditingProfile ? (
                                    <input
                                        type="text"
                                        value={userProfile?.name || ''}
                                        onChange={(e) => onUpdateProfile('name', e.target.value)}
                                        className="w-full bg-black/20 border border-white/10 rounded-xl px-3 py-2.5 text-[13px] text-white focus:outline-none focus:border-j-cyan/50 transition-all"
                                        placeholder="Your Name"
                                    />
                                ) : (
                                    <div className="px-3 py-2.5 bg-white/[0.03] rounded-xl border border-white/5 text-[13px] font-medium text-white/90">
                                        {userProfile?.name || 'Not set'}
                                    </div>
                                )}
                            </div>

                            <div className="space-y-1">
                                <label className="text-[9px] uppercase font-bold text-white/30 pl-1">Role / Profession</label>
                                {isEditingProfile ? (
                                    <input
                                        type="text"
                                        value={userProfile?.profession || ''}
                                        onChange={(e) => onUpdateProfile('profession', e.target.value)}
                                        className="w-full bg-black/20 border border-white/10 rounded-xl px-3 py-2.5 text-[13px] text-white focus:outline-none focus:border-j-cyan/50 transition-all"
                                        placeholder="Software Engineer"
                                    />
                                ) : (
                                    <div className="px-3 py-2.5 bg-white/[0.03] rounded-xl border border-white/5 text-[13px] text-white/80 flex items-center gap-2">
                                        <Briefcase size={12} className="text-white/30" />
                                        {userProfile?.profession || 'Not set'}
                                    </div>
                                )}
                            </div>

                            <div className="space-y-1">
                                <label className="text-[9px] uppercase font-bold text-white/30 pl-1">Location</label>
                                {isEditingProfile ? (
                                    <input
                                        type="text"
                                        value={userProfile?.location || ''}
                                        onChange={(e) => onUpdateProfile('location', e.target.value)}
                                        className="w-full bg-black/20 border border-white/10 rounded-xl px-3 py-2.5 text-[13px] text-white focus:outline-none focus:border-j-cyan/50 transition-all"
                                        placeholder="City, Country"
                                    />
                                ) : (
                                    <div className="px-3 py-2.5 bg-white/[0.03] rounded-xl border border-white/5 text-[13px] text-white/80 flex items-center gap-2">
                                        <MapPin size={12} className="text-white/30" />
                                        {userProfile?.location || 'Not set'}
                                    </div>
                                )}
                            </div>

                            <div className="space-y-1">
                                <label className="text-[9px] uppercase font-bold text-white/30 pl-1">Bio / Context</label>
                                {isEditingProfile ? (
                                    <textarea
                                        value={userProfile?.bio || ''}
                                        onChange={(e) => onUpdateProfile('bio', e.target.value)}
                                        className="w-full bg-black/20 border border-white/10 rounded-xl px-3 py-2.5 text-[12px] text-white focus:outline-none focus:border-j-cyan/50 transition-all resize-none min-h-[80px]"
                                        placeholder="Tell AI about yourself..."
                                    />
                                ) : (
                                    <div className="px-3 py-2.5 bg-white/[0.03] rounded-xl border border-white/5 text-[12px] text-white/60 leading-relaxed italic min-h-[60px]">
                                        {userProfile?.bio || 'No context provided.'}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                );

            case 'memory':
                return (
                    <div className="h-full flex flex-col animate-in slide-in-from-right-5 duration-300">
                        {/* Header */}
                        <div className="flex items-center justify-between mb-4">
                            <button
                                onClick={() => { playClick(); setActivePanel('none'); }}
                                className="p-2 hover:bg-white/10 rounded-xl text-white/50 hover:text-white transition-colors"
                            >
                                <ChevronLeft size={16} />
                            </button>
                            <span className="text-[11px] font-bold uppercase tracking-widest text-white/90">Memory Bank</span>
                            <div className="text-[9px] font-bold text-white/30 bg-white/5 px-2 py-1 rounded-md">
                                {memories.length}
                            </div>
                        </div>

                        {/* Add Memory Input */}
                        <div className="flex gap-2 mb-4">
                            <input
                                type="text"
                                value={newMemoryInput}
                                onChange={(e) => setNewMemoryInput(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && onAddMemory()}
                                placeholder="Add new memory..."
                                className="flex-1 bg-black/20 border border-white/10 rounded-xl px-3 py-2 text-[12px] text-white focus:outline-none focus:border-j-cyan/50 placeholder:text-white/20 transition-all"
                            />
                            <button
                                onClick={() => { playClick(); onAddMemory(); }}
                                disabled={!newMemoryInput.trim()}
                                className="p-2 bg-white/5 hover:bg-j-cyan hover:text-black text-white/40 rounded-xl transition-all disabled:opacity-30"
                            >
                                <Plus size={18} />
                            </button>
                        </div>

                        {/* Memory List */}
                        <div className="flex-1 overflow-y-auto custom-scrollbar pr-1 space-y-2">
                            {memories.length > 0 ? (
                                memories.map((memo) => (
                                    <div key={memo.id} className="group flex items-start justify-between gap-3 p-3 rounded-xl bg-white/[0.03] border border-white/5 hover:bg-white/[0.06] hover:border-white/10 transition-all">
                                        <div className="flex-1">
                                            <p className="text-[11px] text-white/80 leading-relaxed text-left">
                                                {memo.content}
                                            </p>
                                            <div className="mt-1.5 flex items-center gap-2">
                                                <span className="text-[8px] font-bold text-white/20 uppercase tracking-wider">
                                                    {new Date(memo.timestamp).toLocaleDateString()}
                                                </span>
                                            </div>
                                        </div>
                                        <button
                                            onClick={(e) => { e.stopPropagation(); playClick(); onDeleteMemory(memo.id); }}
                                            className="opacity-0 group-hover:opacity-100 p-1.5 text-white/20 hover:text-red-400 hover:bg-red-400/10 rounded-lg transition-all shrink-0"
                                        >
                                            <Trash2 size={12} />
                                        </button>
                                    </div>
                                ))
                            ) : (
                                <div className="flex flex-col items-center justify-center h-40 opacity-30">
                                    <Brain size={32} className="mb-3 text-white/50" />
                                    <span className="text-[10px] text-center max-w-[150px]">Core memory is empty.<br />Add facts to remember.</span>
                                </div>
                            )}
                        </div>
                    </div>
                );

            case 'none':
            default:
                return (
                    <div className="h-full flex flex-col justify-end animate-in fade-in duration-500">
                        <div className="grid grid-cols-2 gap-4">
                            <button
                                onClick={() => { playClick(); setActivePanel('profile'); }}
                                className="flex flex-col items-center justify-center gap-3 p-6 rounded-3xl border border-white/5 bg-white/[0.03] hover:bg-white/[0.08] hover:border-white/20 hover:scale-[1.02] transition-all duration-300 group"
                            >
                                <div className="p-3 rounded-2xl bg-white/5 text-white/40 group-hover:text-j-cyan group-hover:bg-j-cyan/10 transition-colors shadow-lg">
                                    <Fingerprint size={28} strokeWidth={1.5} />
                                </div>
                                <span className="text-[11px] font-bold uppercase tracking-widest text-white/30 group-hover:text-white transition-colors">Identity</span>
                            </button>

                            <button
                                onClick={() => { playClick(); setActivePanel('memory'); }}
                                className="flex flex-col items-center justify-center gap-3 p-6 rounded-3xl border border-white/5 bg-white/[0.03] hover:bg-white/[0.08] hover:border-white/20 hover:scale-[1.02] transition-all duration-300 group"
                            >
                                <div className="p-3 rounded-2xl bg-white/5 text-white/40 group-hover:text-violet-400 group-hover:bg-violet-400/10 transition-colors shadow-lg">
                                    <Brain size={28} strokeWidth={1.5} />
                                </div>
                                <span className="text-[11px] font-bold uppercase tracking-widest text-white/30 group-hover:text-white transition-colors">Memory</span>
                            </button>
                        </div>

                        <div className="mt-8 text-center">
                            <p className="text-[9px] font-bold text-white/10 uppercase tracking-[0.3em]">System Configured</p>
                        </div>
                    </div>
                );
        }
    };

    return (
        <>
            <aside
                style={{
                    width: currentWidth,
                    paddingLeft: currentWidth > 0 ? undefined : 0,
                    paddingRight: currentWidth > 0 ? undefined : 0,
                    opacity: currentWidth > 0 ? 1 : 0
                }}
                className={`flex border-r border-j-cyan/20 flex-col p-6 gap-6 shrink-0 bg-j-panel/90 backdrop-blur-3xl ${isResizing ? '' : 'sidebar-transition'} overflow-hidden relative shadow-[0_0_40px_rgba(0,133,255,0.15)]`}
            >
                {/* 1. Top Navigation Buttons */}
                <div className="flex flex-col gap-3">
                    {navButtons.map((btn, idx) => (
                        <button
                            key={idx}
                            onClick={() => { playClick(); btn.action(); }}
                            className="w-full flex items-center gap-5 px-6 py-4 rounded-2xl border border-white/10 bg-white/[0.03] hover:bg-white/[0.08] hover:border-white/20 transition-all group"
                        >
                            <div className="text-white/40 group-hover:text-j-cyan transition-colors">
                                {btn.icon}
                            </div>
                            <span className="text-[15px] font-semibold text-white/70 group-hover:text-white transition-colors">
                                {btn.label}
                            </span>
                        </button>
                    ))}
                </div>

                {/* 2. Middle Visual Feed Card */}
                <div className="h-[180px] shrink-0 rounded-[2.5rem] border border-white/10 bg-white/[0.02] relative overflow-hidden group shadow-lg flex flex-col items-center justify-center p-4">
                    <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_rgba(0,229,255,0.03),transparent_75%)]"></div>

                    {isActive ? (
                        <video
                            ref={videoRef}
                            autoPlay
                            playsInline
                            muted
                            className="absolute inset-0 w-full h-full object-cover rounded-[2.5rem]"
                        />
                    ) : (
                        <div className="flex flex-col items-center opacity-20">
                            <div className="w-16 h-16 rounded-full border-2 border-dashed border-white/20 flex items-center justify-center mb-4">
                                <Monitor size={32} />
                            </div>
                        </div>
                    )}

                    {/* Overlay Controls */}
                    <div className="absolute bottom-6 right-6 flex items-center gap-3">
                        <button
                            onClick={() => { playClick(); toggleScreenShare(); }}
                            className={`p-3 rounded-2xl border transition-all ${isScreenSharing ? 'bg-j-cyan/10 border-j-cyan/50 text-j-cyan' : 'bg-black/40 border-white/10 text-white/40 hover:text-white'}`}
                        >
                            {isScreenSharing ? <Monitor size={20} /> : <MonitorOff size={20} />}
                        </button>
                        <button
                            onClick={() => { playClick(); toggleCamera(); }}
                            className={`p-3 rounded-2xl border transition-all ${isCameraOn ? 'bg-j-cyan/10 border-j-cyan/50 text-j-cyan' : 'bg-black/40 border-white/10 text-white/40 hover:text-white'}`}
                        >
                            {isCameraOn ? <Camera size={20} /> : <CameraOff size={20} />}
                        </button>
                    </div>
                    <canvas ref={canvasRef} width={640} height={480} className="hidden" />
                </div>

                {/* 3. Bottom Profile/Memory Logic */}
                <div className={`flex-1 min-h-[250px] rounded-[2.5rem] border border-white/10 bg-white/[0.03] p-6 relative overflow-hidden transition-all duration-500 ${activePanel !== 'none' ? 'shadow-[inset_0_0_20px_rgba(0,0,0,0.5)]' : ''}`}>
                    {renderBottomContent()}
                </div>

            </aside>

            {/* Resize Handle */}
            {currentWidth > 0 && (
                <div
                    onMouseDown={onStartResizing}
                    className="hidden lg:flex w-2 bg-transparent cursor-col-resize z-40 transition-all absolute top-16 bottom-0 items-center justify-center group"
                    style={{ left: currentWidth - 4 }}
                >
                    <div className="w-[1px] h-32 bg-white/5 group-hover:bg-j-cyan/30 transition-all rounded-full scale-y-0 group-hover:scale-y-100 origin-center duration-500"></div>
                </div>
            )}
        </>
    );
};

export default SidebarLeft;
