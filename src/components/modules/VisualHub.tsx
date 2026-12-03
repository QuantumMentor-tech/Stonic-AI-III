import React, { useRef, useEffect, useState, useCallback } from 'react';
import ReactDOM from 'react-dom';
import {
    Maximize2, Minimize2, Zap, Layers, ZoomIn, ZoomOut, RotateCcw,
    Move, Download, Printer, GitBranch,
} from 'lucide-react';

// Use the globally-loaded mermaid (CDN in index.html) to avoid version conflicts
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const getMermaid = () => (window as any).mermaid;

// ── Types ────────────────────────────────────────────────────────────────────
interface HistoryItem {
    type: 'image' | 'diagram';
    data: string;
    label: string;
    timestamp: number;
}

interface VisualHubProps {
    isExpanded: boolean;
    onToggleExpand: () => void;
    generatedImage: string | null;
    generatedDiagram: string | null;
    isVisualizing: boolean;
    onReset: () => void;
}

// ── Helpers ──────────────────────────────────────────────────────────────────
const detectDiagramType = (code: string): string => {
    const first = code.trim().toLowerCase().split('\n')[0];
    if (first.includes('mindmap'))                        return 'MINDMAP';
    if (first.includes('sequencediagram') || first.includes('sequence diagram')) return 'SEQUENCE';
    if (first.includes('erdiagram') || first.includes('er diagram'))   return 'ER';
    if (first.includes('classdiagram') || first.includes('class diagram')) return 'CLASS';
    if (first.includes('statediagram'))                   return 'STATE';
    if (first.includes('gantt'))                          return 'GANTT';
    if (first.includes('pie'))                            return 'PIE';
    if (first.includes('timeline'))                       return 'TIMELINE';
    if (first.includes('quadrant'))                       return 'QUADRANT';
    if (first.includes('flowchart') || first.includes('graph')) return 'FLOWCHART';
    return 'DIAGRAM';
};

// ── Inner card component (shared between normal + portal views) ───────────────
interface HubCardProps {
    isPortal?: boolean;
    displayImage: string | null;
    displayDiagram: string | null;
    isVisualizing: boolean;
    isRenderingDiagram: boolean;
    history: HistoryItem[];
    activeHistoryIdx: number | null;
    zoom: number;
    pan: { x: number; y: number };
    isDragging: boolean;
    diagramRef: React.RefObject<HTMLDivElement | null>;
    onWheel: (e: React.WheelEvent) => void;
    onMouseDown: (e: React.MouseEvent) => void;
    onMouseMove: (e: React.MouseEvent) => void;
    onMouseUp: () => void;
    onZoomIn: () => void;
    onZoomOut: () => void;
    onResetView: () => void;
    onDownload: () => void;
    onPrint: () => void;
    onReset: () => void;
    onToggleExpand: () => void;
    isExpanded: boolean;
    onSelectHistory: (idx: number) => void;
}

const DIAGRAM_TYPE_CHIPS = ['Flowchart', 'Mindmap', 'Sequence', 'ER', 'Class', 'Gantt', 'Timeline', 'Pie'];

const HubCard: React.FC<HubCardProps> = ({
    isPortal = false,
    displayImage,
    displayDiagram,
    isVisualizing,
    isRenderingDiagram,
    history,
    activeHistoryIdx,
    zoom,
    pan,
    isDragging,
    diagramRef,
    onWheel,
    onMouseDown,
    onMouseMove,
    onMouseUp,
    onZoomIn,
    onZoomOut,
    onResetView,
    onDownload,
    onPrint,
    onReset,
    onToggleExpand,
    isExpanded,
    onSelectHistory,
}) => {
    const hasContent = !!(displayImage || displayDiagram);
    const isLoading = isVisualizing || isRenderingDiagram;

    const cardClass = isPortal
        ? 'w-full h-full rounded-[2rem] lg:rounded-[2.5rem]'
        : 'w-full max-w-[650px] xl:max-w-[850px] h-full rounded-[2rem] lg:rounded-[2.5rem]';

    return (
        <div className={`
            ${cardClass}
            border border-[rgba(0,229,255,0.12)] bg-[#0b141b]
            relative overflow-hidden flex flex-col
            shadow-[0_0_40px_rgba(0,229,255,0.06),inset_0_1px_0_rgba(0,229,255,0.05)]
            group transition-all duration-300
            hover:border-[rgba(0,229,255,0.20)]
        `}>
            {/* Ambient glow when content is active */}
            {hasContent && !isLoading && (
                <div className="absolute inset-0 pointer-events-none">
                    <div className="absolute top-0 left-1/4 w-1/2 h-px bg-gradient-to-r from-transparent via-[#00e5ff]/30 to-transparent" />
                </div>
            )}

            {/* Corner accents */}
            <div className="absolute top-0 left-0 w-6 h-6 border-t border-l border-[#00e5ff]/20 rounded-tl-[2rem] pointer-events-none opacity-60 group-hover:opacity-100 transition-opacity" />
            <div className="absolute top-0 right-0 w-6 h-6 border-t border-r border-[#00e5ff]/20 rounded-tr-[2rem] pointer-events-none opacity-60 group-hover:opacity-100 transition-opacity" />
            <div className="absolute bottom-0 left-0 w-6 h-6 border-b border-l border-[#00e5ff]/20 rounded-bl-[2rem] pointer-events-none opacity-60 group-hover:opacity-100 transition-opacity" />
            <div className="absolute bottom-0 right-0 w-6 h-6 border-b border-r border-[#00e5ff]/20 rounded-br-[2rem] pointer-events-none opacity-60 group-hover:opacity-100 transition-opacity" />

            {/* Header bar */}
            <div className="flex-none flex items-center justify-between px-5 pt-4 pb-2 relative z-20">
                {/* Status */}
                <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1.5 px-2.5 py-1 bg-[#00e5ff]/[0.06] border border-[#00e5ff]/10 rounded-lg">
                        <div className={`w-1.5 h-1.5 rounded-full ${isLoading ? 'bg-[#00e5ff] animate-pulse' : hasContent ? 'bg-[#00e5ff] animate-ping' : 'bg-[#00e5ff]/40'}`} />
                        <span className="text-[9px] font-mono text-[#00e5ff] font-bold tracking-[0.2em] uppercase">Visual Hub</span>
                        <div className="w-px h-3 bg-[#00e5ff]/15 mx-0.5" />
                        <span className="text-[8px] font-mono text-white/30 uppercase tracking-wider">
                            {isLoading ? 'Processing' : hasContent ? 'Active' : 'Ready'}
                        </span>
                    </div>
                    {/* Diagram type badge */}
                    {displayDiagram && !isLoading && (
                        <span className="px-2 py-0.5 text-[8px] font-mono uppercase tracking-[0.15em] border border-[#00e5ff]/20 text-[#00e5ff]/70 rounded-md bg-[#00e5ff]/5">
                            {detectDiagramType(displayDiagram)}
                        </span>
                    )}
                    {displayImage && !isLoading && (
                        <span className="px-2 py-0.5 text-[8px] font-mono uppercase tracking-[0.15em] border border-purple-500/20 text-purple-400/70 rounded-md bg-purple-500/5">
                            IMAGE
                        </span>
                    )}
                </div>

                {/* Action buttons */}
                <div className="flex items-center gap-1.5">
                    {hasContent && !isLoading && (
                        <>
                            <button
                                onClick={onDownload}
                                className="p-2 rounded-lg border bg-white/[0.03] border-white/[0.06] text-white/30 hover:text-[#00e5ff] hover:border-[#00e5ff]/25 hover:bg-[#00e5ff]/5 transition-all duration-200"
                                title="Download"
                            >
                                <Download size={13} />
                            </button>
                            <button
                                onClick={onPrint}
                                className="p-2 rounded-lg border bg-white/[0.03] border-white/[0.06] text-white/30 hover:text-[#00e5ff] hover:border-[#00e5ff]/25 hover:bg-[#00e5ff]/5 transition-all duration-200"
                                title="Print"
                            >
                                <Printer size={13} />
                            </button>
                            <button
                                onClick={onReset}
                                className="px-2.5 py-1.5 bg-white/[0.03] hover:bg-red-500/10 border border-white/[0.06] hover:border-red-500/25 rounded-lg text-[8px] font-mono text-white/30 hover:text-red-400 transition-all font-bold uppercase tracking-widest"
                            >
                                Clear
                            </button>
                        </>
                    )}
                    <button
                        onClick={onToggleExpand}
                        className={`
                            p-2 rounded-lg border transition-all duration-200 flex items-center justify-center
                            ${isExpanded
                                ? 'bg-[#00e5ff]/15 border-[#00e5ff]/40 text-[#00e5ff] shadow-[0_0_16px_rgba(0,229,255,0.15)]'
                                : 'bg-white/[0.03] border-white/[0.06] text-white/30 hover:text-[#00e5ff] hover:border-[#00e5ff]/25 hover:bg-[#00e5ff]/5'
                            }
                        `}
                        title={isExpanded ? 'Minimize' : 'Fullscreen'}
                    >
                        {isExpanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                    </button>
                </div>
            </div>

            {/* Thin divider */}
            <div className="flex-none h-px bg-white/[0.04] mx-5" />

            {/* Main content area */}
            <div
                className={`
                    flex-1 relative overflow-hidden flex items-center justify-center min-h-0
                    ${hasContent && !isLoading ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : ''}
                `}
                onWheel={onWheel}
                onMouseDown={onMouseDown}
                onMouseMove={onMouseMove}
                onMouseUp={onMouseUp}
                onMouseLeave={onMouseUp}
            >
                {/* Subtle grid pattern */}
                {!hasContent && !isLoading && (
                    <div className="absolute inset-0 opacity-[0.03]"
                        style={{
                            backgroundImage: 'linear-gradient(rgba(0,229,255,1) 1px, transparent 1px), linear-gradient(90deg, rgba(0,229,255,1) 1px, transparent 1px)',
                            backgroundSize: '40px 40px',
                        }}
                    />
                )}

                {/* Image generation spinner */}
                {isVisualizing && (
                    <div className="flex flex-col items-center gap-5">
                        <div className="relative">
                            <div className="w-16 h-16 border border-[#00e5ff]/20 rounded-full animate-spin"
                                style={{ borderTopColor: '#00e5ff', borderRightColor: 'transparent', borderBottomColor: 'transparent', borderLeftColor: 'transparent' }} />
                            <div className="absolute inset-0 flex items-center justify-center">
                                <Zap size={20} className="text-[#00e5ff]" />
                            </div>
                        </div>
                        <div className="flex flex-col items-center gap-2">
                            <p className="text-[11px] font-mono text-[#00e5ff] tracking-[0.3em] uppercase font-semibold">Generating</p>
                            <div className="flex gap-1.5">
                                {[0, 1, 2].map(i => (
                                    <div key={i} className="w-1 h-2.5 bg-[#00e5ff]/40 rounded-full animate-pulse" style={{ animationDelay: `${i * 0.15}s` }} />
                                ))}
                            </div>
                        </div>
                        <p className="text-[9px] font-mono text-white/20 uppercase tracking-[0.2em] max-w-[240px] text-center">
                            Synthesizing visual output...
                        </p>
                    </div>
                )}

                {/* Image */}
                {!isVisualizing && displayImage && (
                    <div
                        className="transition-transform duration-75 ease-out will-change-transform"
                        style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, transformOrigin: 'center center' }}
                    >
                        <img
                            src={displayImage}
                            alt="Generated"
                            className="max-w-[90vw] max-h-[75vh] object-contain rounded-2xl shadow-2xl pointer-events-none"
                        />
                    </div>
                )}

                {/*
                  Diagram — ALWAYS mounted when displayDiagram is set so diagramRef.current
                  is never null when the render effect fires. Hidden via opacity while rendering.
                */}
                {!isVisualizing && displayDiagram && (
                    <div
                        className="w-full h-full flex items-center justify-center p-6 transition-opacity duration-300 ease-out will-change-transform"
                        style={{
                            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                            transformOrigin: 'center center',
                            opacity: isRenderingDiagram ? 0 : 1,
                        }}
                    >
                        <div ref={diagramRef} className="w-full pointer-events-none mermaid-viewer" />
                    </div>
                )}

                {/* Skeleton overlay shown while Mermaid renders (positioned absolute so diagram div stays mounted) */}
                {!isVisualizing && isRenderingDiagram && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 pointer-events-none">
                        <div className="flex flex-col items-center gap-2">
                            <p className="text-[11px] font-mono text-[#00e5ff] tracking-[0.3em] uppercase font-semibold">Rendering</p>
                            <div className="flex gap-1.5">
                                {[0, 1, 2].map(i => (
                                    <div key={i} className="w-1 h-2.5 bg-[#00e5ff]/40 rounded-full animate-pulse" style={{ animationDelay: `${i * 0.15}s` }} />
                                ))}
                            </div>
                        </div>
                        <p className="text-[9px] font-mono text-white/20 uppercase tracking-[0.2em]">
                            Constructing diagram layout...
                        </p>
                    </div>
                )}

                {/* Empty state */}
                {!isVisualizing && !isRenderingDiagram && !hasContent && (
                    <div className="flex flex-col items-center gap-5 px-6 text-center">
                        <div className="w-14 h-14 rounded-full border border-dashed border-white/10 flex items-center justify-center group-hover:border-[#00e5ff]/30 group-hover:rotate-12 transition-all duration-700">
                            <Layers className="text-white/20 group-hover:text-[#00e5ff]/50 transition-colors" size={26} />
                        </div>
                        <div>
                            <h3 className="text-sm font-mono text-white/50 tracking-[0.2em] uppercase font-semibold mb-1">
                                Visual Intelligence Hub
                            </h3>
                            <p className="text-[10px] font-mono text-white/20 max-w-[260px] leading-relaxed">
                                Ask the AI to generate a diagram or image — it appears here instantly.
                            </p>
                        </div>
                        <div className="flex flex-wrap gap-1.5 justify-center max-w-[280px]">
                            {DIAGRAM_TYPE_CHIPS.map(type => (
                                <span key={type} className="px-2.5 py-1 text-[8px] font-mono uppercase tracking-wider border border-[#00e5ff]/10 text-white/20 rounded-lg bg-[#00e5ff]/[0.03] hover:text-[#00e5ff]/50 hover:border-[#00e5ff]/20 transition-colors">
                                    {type}
                                </span>
                            ))}
                        </div>
                        <p className="text-[8px] font-mono text-[#00e5ff]/25 uppercase tracking-[0.25em]">
                            System Ready — Awaiting Data Input
                        </p>
                    </div>
                )}
            </div>

            {/* History strip */}
            {history.length > 1 && !isLoading && (
                <div className="flex-none border-t border-white/[0.04] px-5 py-2.5 flex items-center gap-2">
                    <span className="text-[8px] font-mono text-white/20 uppercase tracking-widest shrink-0">History</span>
                    <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
                        {history.map((item, idx) => (
                            <button
                                key={item.timestamp}
                                onClick={() => onSelectHistory(idx)}
                                title={item.label}
                                className={`
                                    shrink-0 w-9 h-9 rounded-lg border overflow-hidden transition-all duration-200
                                    ${idx === activeHistoryIdx
                                        ? 'border-[#00e5ff]/50 shadow-[0_0_10px_rgba(0,229,255,0.2)] scale-105'
                                        : 'border-white/[0.06] hover:border-[#00e5ff]/25 hover:scale-105'
                                    }
                                `}
                            >
                                {item.type === 'image'
                                    ? <img src={item.data} className="w-full h-full object-cover" alt="" />
                                    : (
                                        <div className="w-full h-full bg-[#0d1117] flex items-center justify-center">
                                            <GitBranch size={12} className={idx === activeHistoryIdx ? 'text-[#00e5ff]/70' : 'text-white/20'} />
                                        </div>
                                    )
                                }
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {/* Zoom controls */}
            {hasContent && !isLoading && (
                <div className="flex-none border-t border-white/[0.04] px-5 py-2.5 flex items-center justify-between">
                    <div className="flex items-center gap-1">
                        <button
                            onClick={onZoomOut}
                            className="p-1.5 rounded-lg bg-white/[0.03] hover:bg-[#00e5ff]/8 border border-white/[0.06] hover:border-[#00e5ff]/20 text-white/30 hover:text-[#00e5ff] transition-all"
                            title="Zoom Out"
                        >
                            <ZoomOut size={13} />
                        </button>
                        <span className="px-2.5 text-[10px] font-mono text-[#00e5ff]/70 font-bold tabular-nums min-w-[44px] text-center">
                            {Math.round(zoom * 100)}%
                        </span>
                        <button
                            onClick={onZoomIn}
                            className="p-1.5 rounded-lg bg-white/[0.03] hover:bg-[#00e5ff]/8 border border-white/[0.06] hover:border-[#00e5ff]/20 text-white/30 hover:text-[#00e5ff] transition-all"
                            title="Zoom In"
                        >
                            <ZoomIn size={13} />
                        </button>
                        <button
                            onClick={onResetView}
                            className="p-1.5 rounded-lg bg-white/[0.03] hover:bg-amber-500/10 border border-white/[0.06] hover:border-amber-500/20 text-white/30 hover:text-amber-400 transition-all ml-1"
                            title="Reset View"
                        >
                            <RotateCcw size={13} />
                        </button>
                    </div>
                    <div className="hidden lg:flex items-center gap-1.5 px-2.5 py-1 bg-[#00e5ff]/[0.04] rounded-lg border border-[#00e5ff]/10">
                        <Move size={10} className="text-[#00e5ff]/50" />
                        <span className="text-[8px] font-mono text-[#00e5ff]/40 uppercase tracking-wider">Drag to pan</span>
                    </div>
                </div>
            )}
        </div>
    );
};

// ── Main component ────────────────────────────────────────────────────────────
const VisualHub: React.FC<VisualHubProps> = ({
    isExpanded,
    onToggleExpand,
    generatedImage,
    generatedDiagram,
    isVisualizing,
    onReset,
}) => {
    // ── Internal state (moved out of parent) ──
    const [zoom, setZoom] = useState(1);
    const [pan, setPan] = useState({ x: 0, y: 0 });
    const [isDragging, setIsDragging] = useState(false);
    const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

    // ── Display state (may differ from latest props when browsing history) ──
    const [displayImage, setDisplayImage] = useState<string | null>(null);
    const [displayDiagram, setDisplayDiagram] = useState<string | null>(null);

    // ── History ──
    const [history, setHistory] = useState<HistoryItem[]>([]);
    const [activeHistoryIdx, setActiveHistoryIdx] = useState<number | null>(null);

    // ── Diagram render state ──
    const [isRenderingDiagram, setIsRenderingDiagram] = useState(false);

    const diagramRef = useRef<HTMLDivElement>(null);

    // ── Push new image to history & display ──
    useEffect(() => {
        if (!generatedImage) return;
        setHistory(prev => {
            const entry: HistoryItem = { type: 'image', data: generatedImage, label: 'Image', timestamp: Date.now() };
            return [entry, ...prev].slice(0, 5);
        });
        setDisplayImage(generatedImage);
        setDisplayDiagram(null);
        setActiveHistoryIdx(0);
        setZoom(1);
        setPan({ x: 0, y: 0 });
    }, [generatedImage]);

    // ── Push new diagram to history & display ──
    useEffect(() => {
        if (!generatedDiagram) return;
        setHistory(prev => {
            const entry: HistoryItem = { type: 'diagram', data: generatedDiagram, label: detectDiagramType(generatedDiagram), timestamp: Date.now() };
            return [entry, ...prev].slice(0, 5);
        });
        setDisplayDiagram(generatedDiagram);
        setDisplayImage(null);
        setActiveHistoryIdx(0);
        setZoom(1);
        setPan({ x: 0, y: 0 });
    }, [generatedDiagram]);

    // ── Clear display when parent resets both to null ──
    useEffect(() => {
        if (!generatedImage && !generatedDiagram) {
            setDisplayImage(null);
            setDisplayDiagram(null);
            setActiveHistoryIdx(null);
            setZoom(1);
            setPan({ x: 0, y: 0 });
        }
    }, [generatedImage, generatedDiagram]);

    // ── Mermaid rendering ──
    useEffect(() => {
        if (!displayDiagram) {
            setIsRenderingDiagram(false);
            return;
        }

        let cancelled = false;
        setIsRenderingDiagram(true);

        const render = async () => {
            // diagramRef may not be mounted yet on first tick — wait one more frame
            if (!diagramRef.current) {
                if (!cancelled) setIsRenderingDiagram(false);
                return;
            }
            diagramRef.current.innerHTML = '';
            try {
                const mm = getMermaid();
                if (!mm) throw new Error('Mermaid not loaded');
                const id = `vh-mmd-${Date.now()}`;
                const { svg } = await mm.render(id, displayDiagram);
                if (!cancelled && diagramRef.current) {
                    diagramRef.current.innerHTML = svg;
                    const svgEl = diagramRef.current.querySelector('svg');
                    if (svgEl) {
                        svgEl.style.maxWidth = '100%';
                        svgEl.style.height = 'auto';
                    }
                }
            } catch (err: any) {
                console.error('[VisualHub] Mermaid render error:', err);
                if (!cancelled && diagramRef.current) {
                    diagramRef.current.innerHTML = `
                        <div style="padding:24px;border:1px solid rgba(239,68,68,0.25);background:rgba(239,68,68,0.05);border-radius:12px;font-family:monospace;font-size:11px;color:rgba(252,165,165,0.8);text-align:left;overflow:auto">
                            <p style="font-weight:bold;margin-bottom:8px;text-transform:uppercase;letter-spacing:0.1em;opacity:0.7">Diagram Syntax Error</p>
                            <pre style="white-space:pre-wrap;margin:0">${err.message || 'Invalid Mermaid syntax'}</pre>
                            <p style="margin-top:12px;opacity:0.4;font-style:italic;font-size:10px">The AI will repair the syntax automatically.</p>
                        </div>
                    `;
                }
            } finally {
                if (!cancelled) setIsRenderingDiagram(false);
            }
        };

        // Small delay so the diagramRef div is guaranteed to be mounted
        const t = setTimeout(render, 120);
        return () => { cancelled = true; clearTimeout(t); };
    }, [displayDiagram, isExpanded]);

    // ── Interaction handlers ──
    const handleWheel = useCallback((e: React.WheelEvent) => {
        if (!displayImage && !displayDiagram) return;
        e.preventDefault();
        const factor = 1.1;
        setZoom(prev => Math.min(Math.max(0.1, e.deltaY < 0 ? prev * factor : prev / factor), 5));
    }, [displayImage, displayDiagram]);

    const handleMouseDown = useCallback((e: React.MouseEvent) => {
        if ((displayImage || displayDiagram) && !isVisualizing && !isRenderingDiagram) {
            setIsDragging(true);
            setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
        }
    }, [displayImage, displayDiagram, isVisualizing, isRenderingDiagram, pan]);

    const handleMouseMove = useCallback((e: React.MouseEvent) => {
        if (isDragging) {
            setPan({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
        }
    }, [isDragging, dragStart]);

    const handleMouseUp = useCallback(() => setIsDragging(false), []);
    const handleResetView = useCallback(() => { setZoom(1); setPan({ x: 0, y: 0 }); }, []);
    const handleZoomIn = useCallback(() => setZoom(prev => Math.min(prev * 1.2, 5)), []);
    const handleZoomOut = useCallback(() => setZoom(prev => Math.max(prev / 1.2, 0.1)), []);

    const handleDownload = useCallback(() => {
        if (displayImage) {
            const a = document.createElement('a');
            a.href = displayImage;
            a.download = `visual-hub-${Date.now()}.png`;
            a.click();
        } else if (displayDiagram && diagramRef.current) {
            const svg = diagramRef.current.querySelector('svg');
            if (svg) {
                const blob = new Blob([svg.outerHTML], { type: 'image/svg+xml' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `diagram-${Date.now()}.svg`;
                a.click();
                URL.revokeObjectURL(url);
            }
        }
    }, [displayImage, displayDiagram]);

    const handlePrint = useCallback(() => window.print(), []);

    const handleSelectHistory = useCallback((idx: number) => {
        const item = history[idx];
        if (!item) return;
        setActiveHistoryIdx(idx);
        if (item.type === 'image') { setDisplayImage(item.data); setDisplayDiagram(null); }
        else { setDisplayDiagram(item.data); setDisplayImage(null); }
        setZoom(1);
        setPan({ x: 0, y: 0 });
    }, [history]);

    // ── Shared props for HubCard ──
    const cardProps = {
        displayImage,
        displayDiagram,
        isVisualizing,
        isRenderingDiagram,
        history,
        activeHistoryIdx,
        zoom,
        pan,
        isDragging,
        diagramRef,
        onWheel: handleWheel,
        onMouseDown: handleMouseDown,
        onMouseMove: handleMouseMove,
        onMouseUp: handleMouseUp,
        onZoomIn: handleZoomIn,
        onZoomOut: handleZoomOut,
        onResetView: handleResetView,
        onDownload: handleDownload,
        onPrint: handlePrint,
        onReset,
        onToggleExpand,
        isExpanded,
        onSelectHistory: handleSelectHistory,
    };

    return (
        <>
            {/* ── Permanent flex slot — always stays in layout flow ── */}
            <div className="hidden md:flex flex-[0.8] xl:flex-[1.0] items-stretch justify-center px-4 lg:px-6 min-h-0">
                {!isExpanded
                    ? <HubCard {...cardProps} />
                    /* Spacer: preserves flex dimensions so SubAgentsPanel never shifts */
                    : <div className="w-full max-w-[650px] xl:max-w-[850px] h-full" />
                }
            </div>

            {/* ── Portal: fullscreen overlay rendered into document.body ──
                Starts at top-[44px] to stay below the 44px Electron title/navbar bar */}
            {isExpanded && ReactDOM.createPortal(
                <div className="fixed inset-x-0 bottom-0 z-[200] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
                    style={{ top: '44px' }}>
                    <HubCard {...cardProps} isPortal={true} />
                </div>,
                document.body
            )}
        </>
    );
};

export default VisualHub;
