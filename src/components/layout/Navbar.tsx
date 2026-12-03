import React from 'react';

const Navbar: React.FC = () => {
    return (
        <nav
            className="w-full flex-none z-[100] flex items-center justify-between px-5 select-none relative"
            style={{
                height: '44px',
                WebkitAppRegion: 'drag',
                backgroundColor: '#07090c',
                borderBottom: '1px solid rgba(0, 229, 255, 0.08)',
            } as any}
        >
            {/* Subtle gradient accent */}
            <div
                className="absolute inset-0 pointer-events-none"
                style={{
                    background: 'linear-gradient(90deg, rgba(0,229,255,0.04) 0%, transparent 40%)',
                }}
            />

            {/* Left — Logo + Name */}
            <div
                className="flex items-center gap-2.5 relative z-10"
                style={{ WebkitAppRegion: 'no-drag' } as any}
            >
                <img
                    src="logo.png"
                    alt="Stonic AI"
                    className="w-[18px] h-[18px] object-contain opacity-90"
                    draggable={false}
                />
                <span
                    className="text-[13px] font-semibold tracking-wide"
                    style={{ color: 'rgba(255,255,255,0.82)', letterSpacing: '0.03em' }}
                >
                    Stonic AI
                </span>
            </div>

            {/* Right — spacer for native window controls (minimize / maximize / close) */}
            <div style={{ width: '138px' }} />
        </nav>
    );
};

export default Navbar;
