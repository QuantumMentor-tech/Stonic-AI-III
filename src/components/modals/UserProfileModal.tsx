import { User, X } from 'lucide-react';
import { useAudio } from '../../hooks/useAudio';


interface UserProfileModalProps {
    isOpen: boolean;
    onClose: () => void;
    userProfile: any;
    handleUpdateProfile: (field: string, value: string) => void;
}

const UserProfileModal: React.FC<UserProfileModalProps> = ({
    isOpen,
    onClose,
    userProfile,
    handleUpdateProfile
}) => {
    const { playClick } = useAudio();
    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-300">
            <div className="absolute inset-0" onClick={onClose} />
            <div className="w-full max-w-lg bg-[#0c0d10] border border-white/5 rounded-2xl shadow-[0_32px_64px_-12px_rgba(0,0,0,1)] overflow-hidden relative z-10 animate-in zoom-in-95 duration-300">
                <div className="p-10 flex flex-col">
                    <div className="flex justify-between items-center mb-10">
                        <div className="flex items-center gap-3">
                            <User size={20} className="text-white/60" />
                            <div>
                                <h2 className="text-lg font-bold text-white tracking-tight leading-none">Identity</h2>
                                <p className="text-[10px] text-white/20 uppercase tracking-[0.2em] font-black mt-1">User Profile</p>
                            </div>
                        </div>
                        <button onClick={onClose} className="p-2 hover:bg-white/5 rounded-lg text-white/40 hover:text-white transition-all">
                            <X size={20} />
                        </button>
                    </div>

                    <div className="space-y-6">
                        {[
                            { label: 'Full Name', field: 'name', placeholder: 'e.g. Usman Ali' },
                            { label: 'Primary Location', field: 'location', placeholder: 'e.g. Islamabad, Pakistan' },
                            { label: 'Profession', field: 'profession', placeholder: 'e.g. Senior Software Engineer' },
                        ].map((item) => (
                            <div key={item.field} className="space-y-2">
                                <label className="text-[10px] font-black text-white/40 uppercase tracking-widest pl-1">{item.label}</label>
                                <input
                                    type="text"
                                    value={userProfile[item.field]}
                                    onChange={(e) => handleUpdateProfile(item.field, e.target.value)}
                                    placeholder={item.placeholder}
                                    className="w-full bg-white/5 border border-white/5 rounded-xl px-4 py-3 text-xs text-white focus:outline-none focus:border-white/20 focus:bg-white/[0.08] transition-all placeholder:text-white/10"
                                />
                            </div>
                        ))}

                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-white/40 uppercase tracking-widest pl-1">Bio / Personal Context</label>
                            <textarea
                                value={userProfile.bio}
                                onChange={(e) => handleUpdateProfile('bio', e.target.value)}
                                placeholder="Tell Cortexa more about yourself..."
                                rows={4}
                                className="w-full bg-white/5 border border-white/5 rounded-xl px-4 py-3 text-xs text-white focus:outline-none focus:border-white/20 focus:bg-white/[0.08] transition-all placeholder:text-white/10 resize-none no-scrollbar"
                            />
                        </div>
                    </div>

                    <div className="mt-8 pt-6 border-t border-white/5 flex items-center justify-between">
                        <div className="text-[9px] text-white/30 font-black uppercase tracking-widest">
                            Sync Status: <span className="text-white/60">Active</span>
                        </div>
                        <button
                            onClick={() => { playClick(); onClose(); }}
                            className="px-8 py-3 bg-white text-black font-bold text-xs rounded-xl hover:bg-white/90 active:scale-95 transition-all shadow-xl"
                        >
                            Save Identity
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default UserProfileModal;
