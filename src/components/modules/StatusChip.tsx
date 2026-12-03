import React from 'react';
import { Activity } from 'lucide-react';

interface StatusChipProps {
    label: string;
}

const StatusChip: React.FC<StatusChipProps> = ({ label }) => (
    <div className="flex items-center gap-2 py-1.5 animate-in fade-in duration-300">
        <div className="w-1 h-1 rounded-full bg-white/15 animate-pulse"></div>
        <span className="text-[9.5px] font-medium text-white/25 uppercase tracking-widest">{label}</span>
    </div>
);

export default StatusChip;
