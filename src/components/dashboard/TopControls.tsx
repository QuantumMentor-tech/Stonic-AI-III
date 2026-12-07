import React, { useRef, useLayoutEffect, useState } from 'react';
import { Brain, Ghost, BookOpen, Settings } from 'lucide-react';

interface TopControlsProps {
    setIsMemoryModalOpen: (open: boolean) => void;
    setIsSoulModalOpen?: (open: boolean) => void;
    setIsSkillsModalOpen?: (open: boolean) => void;
    setIsSettingsModalOpen: (open: boolean) => void;
    playClick: () => void;
    /** px from right edge of this component to the globe's left visible border */
    gapToGlobe?: number;
}

interface ButtonMeta {
    label: string;
    color: string;
    Icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
}

const BUTTON_META: ButtonMeta[] = [
    { label: 'Memory',   color: '#22c55e', Icon: Brain    },
    { label: 'Soul',     color: '#94a3b8', Icon: Ghost    },
    { label: 'Skills',   color: '#3b82f6', Icon: BookOpen },
    { label: 'Settings', color: '#ef4444', Icon: Settings },
];

interface PathInfo {
    d: string;
    color: string;
    x1: number;
    y1: number;
}

const TopControls: React.FC<TopControlsProps> = ({
    setIsMemoryModalOpen,
    setIsSoulModalOpen,
    setIsSkillsModalOpen,
    setIsSettingsModalOpen,
    playClick,
    gapToGlobe = 56,
}) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const buttonRefs   = useRef<(HTMLDivElement | null)[]>([null, null, null, null]);

    const [svgW,      setSvgW]      = useState(240);
    const [svgH,      setSvgH]      = useState(320);
    const [convX,     setConvX]     = useState(240);
    const [convY,     setConvY]     = useState(160);
    const [branchX,   setBranchX]   = useState(0);
    const [pathInfos, setPathInfos] = useState<PathInfo[]>([]);

    useLayoutEffect(() => {
        const calculate = () => {
            const cEl = containerRef.current;
            if (!cEl) return;
            const cRect = cEl.getBoundingClientRect();
            const W = cRect.width;
            const H = cRect.height;
            const totalW = W + gapToGlobe;
            const cx = totalW;
            const cy = H / 2;

            setSvgW(totalW);
            setSvgH(H);
            setConvX(cx);
            setConvY(cy);
            
            const branchXVal = W + gapToGlobe * 0.35;
            setBranchX(branchXVal);

            const infos = buttonRefs.current.map((el, idx): PathInfo => {
                const fallback = { d: '', color: BUTTON_META[idx].color, x1: W, y1: cy };
                if (!el) return fallback;
                const r  = el.getBoundingClientRect();
                const x1 = r.right - cRect.left;
                const y1 = r.top   - cRect.top + r.height / 2;
                const dx = cx - x1;

                // Single trunk branching:
                // All paths curve to a common branch point, then go straight to the globe.
                const branchX = W + gapToGlobe * 0.35;
                const dxBranch = branchX - x1;
                
                // Smooth curve into the branch point
                const cp1x = x1 + dxBranch * 0.55;
                const cp2x = branchX - dxBranch * 0.15;

                return {
                    d    : `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${cp1x.toFixed(1)} ${y1.toFixed(1)}, ${cp2x.toFixed(1)} ${cy.toFixed(1)}, ${branchXVal.toFixed(1)} ${cy.toFixed(1)}`,
                    color: BUTTON_META[idx].color,
                    x1,
                    y1,
                };
            });

            setPathInfos(infos);
        };

        calculate();
        const ro = new ResizeObserver(calculate);
        if (containerRef.current) ro.observe(containerRef.current);
        return () => ro.disconnect();
    }, [gapToGlobe]);

    const handlers = [
        () => { playClick(); setIsMemoryModalOpen(true); },
        () => { playClick(); if (setIsSoulModalOpen) setIsSoulModalOpen(true); },
        () => { playClick(); if (setIsSkillsModalOpen) setIsSkillsModalOpen(true); },
        () => { playClick(); setIsSettingsModalOpen(true); },
    ];

    const ready = pathInfos.length === 4 && svgW > 0;

    return (
        <div ref={containerRef} className="relative flex flex-col justify-center gap-[22px] w-full py-8">

            {/* ═══════════════════════════════════════
                SVG — sci-fi converging lines
            ═══════════════════════════════════════ */}
            <svg
                style={{
                    position     : 'absolute',
                    left         : 0,
                    top          : 0,
                    width        : svgW,
                    height       : svgH,
                    overflow     : 'visible',
                    pointerEvents: 'none',
                    zIndex       : 0,
                }}
                aria-hidden="true"
            >
                <defs>
                    {/* Per-colour gradient (bright at button → dimmer at node) */}
                    {pathInfos.map((p, i) => (
                        <linearGradient
                            key={i}
                            id={`tc-grad-${i}`}
                            gradientUnits="userSpaceOnUse"
                            x1={p.x1} y1={p.y1}
                            x2={convX} y2={convY}
                        >
                            <stop offset="0%"   stopColor={p.color} stopOpacity="1"   />
                            <stop offset="100%" stopColor={p.color} stopOpacity="0.6" />
                        </linearGradient>
                    ))}

                    {/* Soft outer glow */}
                    <filter id="tc-blur-soft" x="-60%" y="-60%" width="220%" height="220%">
                        <feGaussianBlur in="SourceGraphic" stdDeviation="4" />
                    </filter>
                    {/* Medium glow */}
                    <filter id="tc-blur-mid" x="-40%" y="-40%" width="180%" height="180%">
                        <feGaussianBlur in="SourceGraphic" stdDeviation="2" result="b" />
                        <feMerge>
                            <feMergeNode in="b"/>
                            <feMergeNode in="SourceGraphic"/>
                        </feMerge>
                    </filter>
                    {/* Node halo */}
                    <filter id="tc-node-halo" x="-300%" y="-300%" width="700%" height="700%">
                        <feGaussianBlur in="SourceGraphic" stdDeviation="5" result="b" />
                        <feMerge>
                            <feMergeNode in="b"/>
                            <feMergeNode in="SourceGraphic"/>
                        </feMerge>
                    </filter>
                </defs>

                {/* ── Lines ─────────────────────────────── */}
                {pathInfos.map((p, i) => p.d && (
                    <g key={i}>
                        {/* Layer 1 — wide soft halo */}
                        <path
                            id={`tc-path-${i}`}
                            d={p.d}
                            stroke={p.color}
                            strokeWidth="7"
                            fill="none"
                            strokeLinecap="round"
                            opacity="0.1"
                            filter="url(#tc-blur-soft)"
                        />
                        {/* Layer 2 — medium glow core */}
                        <path
                            d={p.d}
                            stroke={`url(#tc-grad-${i})`}
                            strokeWidth="2.5"
                            fill="none"
                            strokeLinecap="round"
                            opacity="0.45"
                            filter="url(#tc-blur-mid)"
                        />
                        {/* Layer 3 — bright thin centre line */}
                        <path
                            d={p.d}
                            stroke={`url(#tc-grad-${i})`}
                            strokeWidth="1.2"
                            fill="none"
                            strokeLinecap="round"
                            opacity="1"
                        />

                        {/* Layer 4 — scanning dash (data-packet pulse) */}
                        <path
                            d={p.d}
                            stroke={p.color}
                            strokeWidth="2"
                            fill="none"
                            strokeLinecap="round"
                            strokeDasharray="10 500"
                            opacity="0.85"
                            filter="url(#tc-blur-mid)"
                        >
                            <animate
                                attributeName="strokeDashoffset"
                                from="510"
                                to="0"
                                dur={`${2.4 + i * 0.28}s`}
                                repeatCount="indefinite"
                            />
                        </path>

                        {/* ── Circuit connector at button end ── */}
                        {/* Vertical tick */}
                        <line
                            x1={p.x1} y1={p.y1 - 5}
                            x2={p.x1} y2={p.y1 + 5}
                            stroke={p.color} strokeWidth="1.2"
                            opacity="0.55" strokeLinecap="round"
                        />
                        {/* Start dot with glow */}
                        <circle cx={p.x1} cy={p.y1} r="2.4"
                            fill={p.color} opacity="0.9"
                            filter="url(#tc-blur-mid)"
                        />
                        <circle cx={p.x1} cy={p.y1} r="1.2"
                            fill="white" opacity="0.7"
                        />

                        {/* ── Flowing particle A (larger, leads) */}
                        <circle r="2.2" fill={p.color} opacity="0.95" filter="url(#tc-blur-mid)">
                            <animateMotion
                                dur={`${1.6 + i * 0.25}s`}
                                begin={`${i * 0.4}s`}
                                repeatCount="indefinite"
                            >
                                <mpath href={`#tc-path-${i}`} />
                            </animateMotion>
                        </circle>

                        {/* ── Flowing particle B (smaller, trails) */}
                        <circle r="1.3" fill={p.color} opacity="0.55">
                            <animateMotion
                                dur={`${1.6 + i * 0.25}s`}
                                begin={`${i * 0.4 + (1.6 + i * 0.25) * 0.5}s`}
                                repeatCount="indefinite"
                            >
                                <mpath href={`#tc-path-${i}`} />
                            </animateMotion>
                        </circle>
                    </g>
                ))}

                {/* ── Split Node ──────────────────── */}
                {ready && (
                    <g>
                        {/* Hidden path for motion particles */}
                        <path
                            id="tc-main-trunk"
                            d={`M ${branchX} ${convY} L ${convX} ${convY}`}
                            fill="none"
                        />

                        {/* Connecting dot point representing the split */}
                        <circle cx={branchX} cy={convY} r="4" fill="none" stroke="#00C2FF" strokeWidth="2" opacity="0.8" filter="url(#tc-node-halo)" />
                        <circle cx={branchX} cy={convY} r="2" fill="white" opacity="0.9" />

                        {/* ── Main Trunk Server Line (Dark Blue) ── */}
                        {/* Layer 1 — wide soft halo (Thickened) */}
                        <path
                            d={`M ${branchX} ${convY} L ${convX} ${convY}`}
                            stroke="#1e3a8a" /* deeper blue blur */
                            strokeWidth="14"
                            opacity="0.6"
                            filter="url(#tc-blur-soft)"
                            strokeLinecap="round"
                        />
                        {/* Layer 2 — medium glow core (Thickened) */}
                        <path
                            d={`M ${branchX} ${convY} L ${convX} ${convY}`}
                            stroke="#2563eb"
                            strokeWidth="5"
                            opacity="0.8"
                            filter="url(#tc-blur-mid)"
                            strokeLinecap="round"
                        />
                        {/* Layer 3 — bright thin centre line */}
                        <path
                            d={`M ${branchX} ${convY} L ${convX} ${convY}`}
                            stroke="#60a5fa"
                            strokeWidth="2"
                            opacity="1"
                            strokeLinecap="round"
                        />
                        
                        {/* Layer 4 — pulsing data over main trunk */}
                        <path
                            d={`M ${branchX} ${convY} L ${convX} ${convY}`}
                            stroke="#93c5fd"
                            strokeWidth="3.5"
                            strokeDasharray="25 150"
                            opacity="0.9"
                            filter="url(#tc-blur-mid)"
                            strokeLinecap="round"
                        >
                            <animate
                                attributeName="strokeDashoffset"
                                from="175"
                                to="0"
                                dur="1.2s"
                                repeatCount="indefinite"
                            />
                        </path>

                        {/* ── Highly Visible Flowing Particles on Trunk ── */}
                        <circle r="3.5" fill="#60a5fa" opacity="1" filter="url(#tc-blur-mid)">
                            <animateMotion
                                dur="1.2s"
                                repeatCount="indefinite"
                            >
                                <mpath href="#tc-main-trunk" />
                            </animateMotion>
                        </circle>
                        <circle r="2" fill="#ffffff" opacity="0.9">
                            <animateMotion
                                dur="1.2s"
                                begin="0.3s"
                                repeatCount="indefinite"
                            >
                                <mpath href="#tc-main-trunk" />
                            </animateMotion>
                        </circle>
                        <circle r="2.5" fill="#3b82f6" opacity="0.9" filter="url(#tc-blur-mid)">
                            <animateMotion
                                dur="1.2s"
                                begin="0.8s"
                                repeatCount="indefinite"
                            >
                                <mpath href="#tc-main-trunk" />
                            </animateMotion>
                        </circle>

                        {/* End Node connecting to Globe */}
                        <circle cx={convX} cy={convY} r="3" fill="#3b82f6" opacity="1" filter="url(#tc-blur-mid)" />
                    </g>
                )}

                {/* ── End Node ──────────────────── */}
                {ready && (
                    <g>
                        {/* Vertical tick */}
                        <line
                            x1={convX} y1={convY - 5}
                            x2={convX} y2={convY + 5}
                            stroke="#00C2FF" strokeWidth="1.2"
                            opacity="0.55" strokeLinecap="round"
                        />
                        {/* Start dot with glow */}
                        <circle cx={convX} cy={convY} r="2.4"
                            fill="#00C2FF" opacity="0.9"
                            filter="url(#tc-blur-mid)"
                        />
                        <circle cx={convX} cy={convY} r="1.2"
                            fill="white" opacity="0.7"
                        />
                    </g>
                )}


            </svg>

            {/* ═══════════════════════════════════════
                Buttons
            ═══════════════════════════════════════ */}
            {BUTTON_META.map((meta, idx) => (
                <div
                    key={idx}
                    ref={el => { buttonRefs.current[idx] = el; }}
                    className="relative z-10 w-[140px] md:w-[192px]"
                >
                    <button
                        onClick={handlers[idx]}
                        className="
                            w-full flex items-center gap-[13px] px-[16px] py-[13px]
                            rounded-xl select-none
                            bg-[#070c12]/85 backdrop-blur-md
                            border border-white/[0.07] hover:border-white/[0.18]
                            hover:bg-[#0b1520]/90
                            transition-all duration-200 group
                        "
                        style={{
                            boxShadow: `0 0 0 1px ${meta.color}12, 0 2px 8px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.03)`,
                        }}
                    >
                        {/* Coloured icon badge */}
                        <span
                            className="flex items-center justify-center w-[34px] h-[34px] rounded-[10px] shrink-0 transition-all duration-200 group-hover:scale-110"
                            style={{
                                background: `${meta.color}16`,
                                border    : `1px solid ${meta.color}38`,
                                color     : meta.color,
                                boxShadow : `0 0 10px ${meta.color}18`,
                            }}
                        >
                            <meta.Icon size={18} strokeWidth={1.7} />
                        </span>

                        {/* Label */}
                        <span className="text-[13px] font-semibold tracking-[0.05em] text-white/55 group-hover:text-white/85 transition-colors capitalize leading-none">
                            {meta.label}
                        </span>

                        {/* Subtle right-edge indicator */}
                        <span
                            className="ml-auto w-[3px] h-[3px] rounded-full shrink-0 opacity-50 group-hover:opacity-100 transition-opacity"
                            style={{ background: meta.color }}
                        />
                    </button>
                </div>
            ))}
        </div>
    );
};

export default TopControls;
