// ── Shared UI Primitives for Settings Sections ───────────────────────────────
// Reusable micro-components used across all settings section files.

import React from 'react';

export const InputField: React.FC<{
    label: string;
    value: string;
    onChange: (v: string) => void;
    helper: string;
}> = ({ label, value, onChange, helper }) => (
    <div className="space-y-1.5">
        <div className="flex items-center justify-between">
            <label className="text-[11px] font-medium text-white/70">{label}</label>
            <span className="text-[10px] text-white/40 font-mono hidden sm:block">{helper}</span>
        </div>
        <input
            type="password"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="w-full bg-transparent border border-white/10 rounded-lg px-3 py-2 text-white text-[12px] font-mono focus:outline-none focus:border-white/30 focus:bg-white/[0.03] transition-all"
            placeholder="••••••••••••••••"
        />
    </div>
);

export const Switch: React.FC<{ checked: boolean; onChange: () => void }> = ({ checked, onChange }) => (
    <button
        onClick={onChange}
        className={`relative w-10 h-6 rounded-full transition-all duration-300 border ${checked ? 'bg-white border-white' : 'bg-transparent border-white/20'}`}
    >
        <div className={`absolute top-0.5 w-4 h-4 rounded-full transition-all duration-300 shadow-sm ${checked ? 'left-5 bg-black' : 'left-0.5 bg-white/60'}`} />
    </button>
);
