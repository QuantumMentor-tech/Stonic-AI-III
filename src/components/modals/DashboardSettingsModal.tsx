import { Sliders, X } from 'lucide-react';
import { useAudio } from '../../hooks/useAudio';

interface DashboardSettingsModalProps {
    isOpen: boolean;
    onClose: () => void;
    dashboardSettings: any;
    handleUpdateDashboardSettings: (settings: any) => void;
}

const DashboardSettingsModal: React.FC<DashboardSettingsModalProps> = ({
    isOpen,
    onClose,
    dashboardSettings,
    handleUpdateDashboardSettings
}) => {
    const { playClick } = useAudio();
    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-300">
            <div className="absolute inset-0" onClick={onClose} />
            <div className="w-full max-w-md bg-[#0a0a0a] border border-white/[0.08] rounded-xl shadow-2xl overflow-hidden relative z-10 animate-in zoom-in-95 duration-300">
                <div className="p-8 flex flex-col">
                    <div className="flex justify-between items-center mb-8">
                        <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center">
                                <Sliders size={14} className="text-white/60" />
                            </div>
                            <div>
                                <h2 className="text-sm font-medium text-white tracking-tight leading-none">Preferences</h2>
                                <p className="text-[10px] text-white/40 mt-1">Dashboard Config</p>
                            </div>
                        </div>
                        <button onClick={onClose} className="p-1.5 hover:bg-white/5 border border-transparent hover:border-white/10 rounded-md text-white/40 hover:text-white transition-all">
                            <X size={14} />
                        </button>
                    </div>

                    <div className="space-y-6">
                        <div className="space-y-1.5">
                            <label className="text-[11px] font-medium text-white/70">Interests</label>
                            <input
                                type="text"
                                value={dashboardSettings.interests.join(', ')}
                                onChange={(e) => handleUpdateDashboardSettings({ ...dashboardSettings, interests: e.target.value.split(',').map(s => s.trim()) })}
                                placeholder="e.g. Tech, AI, Global Economy"
                                className="w-full h-10 bg-transparent border border-white/10 rounded-lg px-3 text-[12px] text-white placeholder:text-white/20 focus:outline-none focus:border-white/30 focus:bg-white/[0.03] transition-all"
                            />
                            <p className="text-[10px] text-white/40">Separate interests with commas</p>
                        </div>

                        <div className="space-y-1.5">
                            <label className="text-[11px] font-medium text-white/70">Refresh Rate (seconds)</label>
                            <input
                                type="number"
                                value={dashboardSettings.refreshInterval}
                                onChange={(e) => handleUpdateDashboardSettings({ ...dashboardSettings, refreshInterval: parseInt(e.target.value) || 3600 })}
                                placeholder="e.g. 3600"
                                className="w-full h-10 bg-transparent border border-white/10 rounded-lg px-3 text-[12px] text-white placeholder:text-white/20 focus:outline-none focus:border-white/30 focus:bg-white/[0.03] transition-all"
                            />
                        </div>
                    </div>

                    <div className="mt-8 pt-6 border-t border-white/10 flex items-center justify-between">
                        <p className="text-[10px] text-white/40">Changes are saved locally.</p>
                        <button
                            onClick={() => { playClick(); onClose(); }}
                            className="px-5 py-2 bg-white text-black font-semibold text-[11px] rounded-lg hover:bg-white/90 focus:ring-2 focus:ring-white/20 active:scale-95 transition-all shadow-sm"
                        >
                            Save Changes
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default DashboardSettingsModal;
