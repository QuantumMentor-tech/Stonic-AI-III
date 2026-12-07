// ── General Settings Section ──────────────────────────────────────────────────
// Shows: Platform info, App version.

import React from 'react';

interface GeneralSectionProps {
    sysInfo: any;
    appVersion: string;
    handleSaveAPIKeys: () => void;
    playClick: () => void;
}

const GeneralSection: React.FC<GeneralSectionProps> = ({
    sysInfo, appVersion
}) => (
    <div className="space-y-8 animate-in slide-in-from-bottom-4 duration-500">
        <div className="grid grid-cols-2 gap-6">
            <div className="p-6 rounded-3xl border border-white/5 bg-white/[0.02] space-y-1">
                <p className="text-[10px] font-black text-white/20 uppercase tracking-widest">Platform</p>
                <p className="text-lg font-bold text-white">{sysInfo?.os?.platform || 'Windows 11'}</p>
            </div>
            <div className="p-6 rounded-3xl border border-white/5 bg-white/[0.02] space-y-1">
                <p className="text-[10px] font-black text-white/20 uppercase tracking-widest">App Version</p>
                <p className="text-lg font-bold text-white">v{appVersion || '1.1.4'}</p>
            </div>
        </div>
    </div>
);

export default GeneralSection;
