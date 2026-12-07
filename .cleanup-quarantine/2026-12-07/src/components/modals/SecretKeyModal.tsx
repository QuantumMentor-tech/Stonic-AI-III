import React, { useState } from 'react';
import { Key, ShieldCheck, AlertCircle, ArrowRight, Loader2 } from 'lucide-react';
import { useAudio } from '../../hooks/useAudio';

interface SecretKeyModalProps {
    isOpen: boolean;
    onClose: (key?: string) => void;
}

const SecretKeyModal: React.FC<SecretKeyModalProps> = ({ isOpen, onClose }) => {
    const [key, setKey] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const { playClick } = useAudio();

    if (!isOpen) return null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        playClick();
        if (!key.trim()) {
            setError('Secret Key required');
            return;
        }

        setIsSubmitting(true);
        setError(null);

        try {
            if (!key.startsWith('AIza')) {
                throw new Error('Key must start with "AIza"');
            }

            const success = await (window as any).electronAPI.invoke('save-gemini-token', key.trim());
            if (success) onClose(key.trim());
            else throw new Error('Save failed');
        } catch (err: any) {
            setError(err.message || 'Verification failed');
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-300">
            <div className="w-full max-w-sm bg-[#0c0d10] border border-white/5 rounded-2xl shadow-[0_32px_64px_-12px_rgba(0,0,0,1)] overflow-hidden animate-in zoom-in-95 duration-500">
                <div className="p-10 space-y-8">
                    <div className="flex flex-col items-center text-center space-y-4">
                        <div className="p-4 bg-white/5 rounded-2xl border border-white/5">
                            <ShieldCheck size={32} className="text-white/60" />
                        </div>
                        <div className="space-y-1">
                            <h2 className="text-xl font-bold text-white tracking-tight">Access Control</h2>
                            <p className="text-[10px] text-white/20 uppercase tracking-[0.2em] font-black mt-1">Authentication Required</p>
                        </div>
                    </div>

                    <form onSubmit={handleSubmit} className="space-y-6">
                        <div className="space-y-3">
                            <div className="relative group">
                                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                                    <Key size={16} className="text-white/20" />
                                </div>
                                <input
                                    type="password"
                                    value={key}
                                    onChange={(e) => setKey(e.target.value)}
                                    placeholder="Enter your Secret Key"
                                    className="w-full bg-white/5 border border-white/5 rounded-xl py-4 pl-12 pr-4 text-white placeholder:text-white/10 focus:outline-none focus:border-white/20 focus:bg-white/[0.08] transition-all font-mono text-xs"
                                    disabled={isSubmitting}
                                />
                            </div>
                            <p className="text-[9px] text-white/10 text-center uppercase tracking-widest font-black">
                                Local Encryption Active
                            </p>
                        </div>

                        {error && (
                            <div className="flex items-center gap-2 p-3 bg-red-500/5 border border-red-500/10 rounded-xl animate-in shake duration-300">
                                <AlertCircle size={14} className="text-red-400 shrink-0" />
                                <p className="text-[10px] text-red-300 font-medium">{error}</p>
                            </div>
                        )}

                        <button
                            type="submit"
                            disabled={isSubmitting}
                            className="w-full bg-white text-black hover:bg-white/90 active:scale-[0.98] font-bold py-4 rounded-xl flex items-center justify-center gap-2 transition-all shadow-xl"
                        >
                            {isSubmitting ? (
                                <Loader2 size={18} className="animate-spin" />
                            ) : (
                                <>
                                    <span>Verify Access</span>
                                    <ArrowRight size={18} />
                                </>
                            )}
                        </button>
                    </form>
                </div>

                <div className="px-10 py-5 bg-white/[0.01] border-t border-white/5">
                    <p className="text-[8px] text-white/10 text-center uppercase tracking-[0.3em] font-black">
                        Secure Environment • Cortexa OS
                    </p>
                </div>
            </div>
        </div>
    );
};

export default SecretKeyModal;

