import React, { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import { Maximize2, Minimize2, Zap, Layers, ZoomIn, ZoomOut, RotateCcw, Move } from 'lucide-react';
import {
    ReactFlow,
    Background,
    Controls,
    MiniMap,
    useNodesState,
    useEdgesState,
    Node,
    Edge,
    BackgroundVariant,
    MarkerType,
    Position,
    Handle,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';

// ─── Type Definitions ─────────────────────────────────────────────────────────

export interface DiagramData {
    title: string;
    type: string;
    nodes: {
        id: string;
        label: string;
        type?: string;
        style?: string;
        icon?: string;
    }[];
    edges: {
        id: string;
        source: string;
        target: string;
        label?: string;
        type?: string;
    }[];
    layout?: string;
}

interface VisualHubProps {
    isExpanded: boolean;
    onToggleExpand: () => void;
    generatedImage: string | null;
    generatedDiagram: string | null;
    isVisualizing: boolean;
    isDiagramRendering: boolean;
    onReset: () => void;
    zoom: number;
    setZoom: React.Dispatch<React.SetStateAction<number>>;
    pan: { x: number; y: number };
    setPan: React.Dispatch<React.SetStateAction<{ x: number; y: number }>>;
    isDragging: boolean;
    setIsDragging: React.Dispatch<React.SetStateAction<boolean>>;
    dragStart: { x: number; y: number };
    setDragStart: React.Dispatch<React.SetStateAction<{ x: number; y: number }>>;
}

// ─── Style Palette ─────────────────────────────────────────────────────────────

const nodeStyleMap: Record<string, React.CSSProperties> = {
    primary: {
        background: 'linear-gradient(135deg, rgba(0,229,255,0.15) 0%, rgba(0,229,255,0.05) 100%)',
        border: '1px solid rgba(0,229,255,0.6)',
        color: '#00e5ff',
        boxShadow: '0 0 20px rgba(0,229,255,0.2)',
    },
    success: {
        background: 'linear-gradient(135deg, rgba(0,255,136,0.15) 0%, rgba(0,255,136,0.05) 100%)',
        border: '1px solid rgba(0,255,136,0.6)',
        color: '#00ff88',
        boxShadow: '0 0 20px rgba(0,255,136,0.2)',
    },
    warning: {
        background: 'linear-gradient(135deg, rgba(255,170,0,0.15) 0%, rgba(255,170,0,0.05) 100%)',
        border: '1px solid rgba(255,170,0,0.6)',
        color: '#ffaa00',
        boxShadow: '0 0 20px rgba(255,170,0,0.2)',
    },
    danger: {
        background: 'linear-gradient(135deg, rgba(255,59,59,0.15) 0%, rgba(255,59,59,0.05) 100%)',
        border: '1px solid rgba(255,59,59,0.6)',
        color: '#ff3b3b',
        boxShadow: '0 0 20px rgba(255,59,59,0.2)',
    },
    info: {
        background: 'linear-gradient(135deg, rgba(139,92,246,0.15) 0%, rgba(139,92,246,0.05) 100%)',
        border: '1px solid rgba(139,92,246,0.6)',
        color: '#a78bfa',
        boxShadow: '0 0 20px rgba(139,92,246,0.2)',
    },
    muted: {
        background: 'linear-gradient(135deg, rgba(255,255,255,0.06) 0%, rgba(255,255,255,0.02) 100%)',
        border: '1px solid rgba(255,255,255,0.15)',
        color: 'rgba(255,255,255,0.6)',
        boxShadow: 'none',
    },
    default: {
        background: 'linear-gradient(135deg, rgba(255,255,255,0.08) 0%, rgba(255,255,255,0.03) 100%)',
        border: '1px solid rgba(255,255,255,0.2)',
        color: 'rgba(255,255,255,0.9)',
        boxShadow: '0 4px 20px rgba(0,0,0,0.3)',
    },
};

// ─── Custom Node Component ──────────────────────────────────────────────────────

const StonicNode = ({ data }: { data: any }) => {
    const style = nodeStyleMap[data.nodeStyle || 'default'];
    const isInput = data.nodeType === 'input';
    const isOutput = data.nodeType === 'output';

    return (
        <div
            style={{
                ...style,
                padding: '10px 18px',
                borderRadius: '12px',
                minWidth: '120px',
                maxWidth: '220px',
                backdropFilter: 'blur(10px)',
                fontFamily: 'monospace',
                fontSize: '12px',
                fontWeight: 600,
                textAlign: 'center',
                cursor: 'default',
                transition: 'all 0.2s ease',
                letterSpacing: '0.03em',
            }}
        >
            {!isInput && <Handle type="target" position={Position.Top} style={{ background: 'rgba(255,255,255,0.3)', border: '1px solid rgba(255,255,255,0.2)', width: 8, height: 8 }} />}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', flexWrap: 'wrap' }}>
                {data.icon && <span style={{ fontSize: '14px' }}>{data.icon}</span>}
                <span>{data.label}</span>
            </div>
            {!isOutput && <Handle type="source" position={Position.Bottom} style={{ background: 'rgba(255,255,255,0.3)', border: '1px solid rgba(255,255,255,0.2)', width: 8, height: 8 }} />}
        </div>
    );
};

const nodeTypes = { stonicNode: StonicNode };

// ─── Auto Layout using simple positioning ──────────────────────────────────────

const autoLayout = (
    rawNodes: DiagramData['nodes'],
    rawEdges: DiagramData['edges'],
    layout: string = 'TB'
): { nodes: Node[]; edges: Edge[] } => {
    const isLR = layout === 'LR' || layout === 'RL';
    const nodeW = 180;
    const nodeH = 60;
    const gapX = isLR ? 220 : 240;
    const gapY = isLR ? 120 : 100;

    // Build adjacency for level assignment
    const inDegree: Record<string, number> = {};
    const children: Record<string, string[]> = {};
    rawNodes.forEach(n => { inDegree[n.id] = 0; children[n.id] = []; });
    rawEdges.forEach(e => {
        inDegree[e.target] = (inDegree[e.target] || 0) + 1;
        if (children[e.source]) children[e.source].push(e.target);
        else children[e.source] = [e.target];
    });

    // BFS to assign levels
    const levels: Record<string, number> = {};
    const queue = rawNodes.filter(n => (inDegree[n.id] || 0) === 0).map(n => n.id);
    queue.forEach(id => { levels[id] = 0; });
    const visited = new Set(queue);
    let qi = 0;
    while (qi < queue.length) {
        const cur = queue[qi++];
        (children[cur] || []).forEach(child => {
            levels[child] = Math.max(levels[child] || 0, (levels[cur] || 0) + 1);
            if (!visited.has(child)) { visited.add(child); queue.push(child); }
        });
    }
    // Any unvisited nodes get level 0
    rawNodes.forEach(n => { if (levels[n.id] === undefined) levels[n.id] = 0; });

    // Group by level
    const byLevel: Record<number, string[]> = {};
    rawNodes.forEach(n => {
        const lv = levels[n.id] || 0;
        if (!byLevel[lv]) byLevel[lv] = [];
        byLevel[lv].push(n.id);
    });

    // Assign positions
    const positions: Record<string, { x: number; y: number }> = {};
    Object.entries(byLevel).forEach(([lvStr, ids]) => {
        const lv = parseInt(lvStr);
        const count = ids.length;
        ids.forEach((id, i) => {
            const offset = (i - (count - 1) / 2);
            if (isLR) {
                positions[id] = { x: lv * gapX, y: offset * gapY };
            } else {
                positions[id] = { x: offset * gapX, y: lv * gapY };
            }
        });
    });

    const nodes: Node[] = rawNodes.map(n => ({
        id: n.id,
        type: 'stonicNode',
        position: positions[n.id] || { x: 0, y: 0 },
        data: {
            label: n.label,
            icon: n.icon || '',
            nodeStyle: n.style || 'default',
            nodeType: n.type || 'default',
        },
        width: nodeW,
        height: nodeH,
    }));

    const edges: Edge[] = rawEdges.map(e => ({
        id: e.id,
        source: e.source,
        target: e.target,
        label: e.label || '',
        type: e.type || 'smoothstep',
        animated: false,
        markerEnd: { type: MarkerType.ArrowClosed, color: 'rgba(255,255,255,0.4)', width: 16, height: 16 },
        style: { stroke: 'rgba(255,255,255,0.25)', strokeWidth: 1.5 },
        labelStyle: { fill: 'rgba(255,255,255,0.5)', fontSize: 10, fontFamily: 'monospace' },
        labelBgStyle: { fill: 'rgba(0,0,0,0.5)', borderRadius: 4 },
        labelBgPadding: [4, 4] as [number, number],
    }));

    return { nodes, edges };
};

// ─── Diagram Renderer Component ────────────────────────────────────────────────

const DiagramRenderer = ({ diagramData }: { diagramData: DiagramData }) => {
    const { nodes: initNodes, edges: initEdges } = useMemo(
        () => autoLayout(diagramData.nodes, diagramData.edges, diagramData.layout || 'TB'),
        [diagramData]
    );
    const [nodes, , onNodesChange] = useNodesState(initNodes);
    const [edges, , onEdgesChange] = useEdgesState(initEdges);

    return (
        <div style={{ width: '100%', height: '100%', borderRadius: '1rem', overflow: 'hidden' }}>
            {diagramData.title && (
                <div style={{
                    position: 'absolute', top: 12, left: '50%', transform: 'translateX(-50%)',
                    zIndex: 10, background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(10px)',
                    border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px',
                    padding: '4px 14px', fontFamily: 'monospace', fontSize: '11px',
                    color: 'rgba(255,255,255,0.7)', letterSpacing: '0.15em', textTransform: 'uppercase',
                    pointerEvents: 'none',
                }}>
                    {diagramData.title}
                </div>
            )}
            <ReactFlow
                nodes={nodes}
                edges={edges}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                nodeTypes={nodeTypes}
                colorMode="dark"
                fitView
                fitViewOptions={{ padding: 0.3 }}
                minZoom={0.2}
                maxZoom={3}
                proOptions={{ hideAttribution: true }}
            >
                <Background
                    variant={BackgroundVariant.Dots}
                    gap={20}
                    size={1}
                    color="rgba(255,255,255,0.06)"
                />
                <Controls
                    style={{
                        background: 'rgba(0,0,0,0.6)',
                        border: '1px solid rgba(255,255,255,0.1)',
                        borderRadius: '10px',
                        backdropFilter: 'blur(10px)',
                    }}
                />
                <MiniMap
                    style={{
                        background: 'rgba(0,0,0,0.6)',
                        border: '1px solid rgba(255,255,255,0.1)',
                        borderRadius: '10px',
                    }}
                    nodeColor="rgba(0,229,255,0.4)"
                    maskColor="rgba(0,0,0,0.4)"
                />
            </ReactFlow>
        </div>
    );
};

// ─── Main VisualHub Component ──────────────────────────────────────────────────

const VisualHub: React.FC<VisualHubProps> = ({
    isExpanded,
    onToggleExpand,
    generatedImage,
    generatedDiagram,
    isVisualizing,
    isDiagramRendering,
    onReset,
    zoom,
    setZoom,
    pan,
    setPan,
    isDragging,
    setIsDragging,
    dragStart,
    setDragStart,
}) => {
    const [diagramData, setDiagramData] = useState<DiagramData | null>(null);
    const [parseError, setParseError] = useState<string | null>(null);

    // Parse diagram JSON when generatedDiagram changes
    useEffect(() => {
        if (!generatedDiagram) {
            setDiagramData(null);
            setParseError(null);
            return;
        }
        try {
            const data = JSON.parse(generatedDiagram) as DiagramData;
            if (!data.nodes || !data.edges) throw new Error('Missing nodes or edges');
            setDiagramData(data);
            setParseError(null);
        } catch (err: any) {
            console.error('Diagram parse error:', err);
            setParseError('Could not render diagram. AI response format error.');
            setDiagramData(null);
        }
    }, [generatedDiagram]);

    // Image pan/zoom handlers
    const handleWheel = (e: React.WheelEvent) => {
        if (!generatedImage) return;
        e.preventDefault();
        const scaleBy = 1.1;
        const newZoom = e.deltaY < 0 ? zoom * scaleBy : zoom / scaleBy;
        setZoom(Math.min(Math.max(0.1, newZoom), 5));
    };

    const handleMouseDown = (e: React.MouseEvent) => {
        if (generatedImage && !isVisualizing) {
            setIsDragging(true);
            setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
        }
    };

    const handleMouseMove = (e: React.MouseEvent) => {
        if (isDragging) setPan({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
    };

    const handleMouseUp = () => setIsDragging(false);

    const resetView = () => { setZoom(1); setPan({ x: 0, y: 0 }); };

    const hasDiagram = diagramData !== null || parseError !== null;

    return (
        <div className={`
            ${isExpanded
                ? 'fixed inset-4 z-[100] flex items-center justify-center'
                : 'hidden md:flex flex-[0.8] xl:flex-[1.0] items-start justify-center pb-6 lg:pb-12 px-4 lg:px-8'
            }
        `}>
            <div className={`
                ${isExpanded
                    ? 'w-full h-full rounded-[2.5rem] lg:rounded-[3.5rem]'
                    : 'w-full max-w-[650px] xl:max-w-[850px] h-full rounded-[2.5rem] lg:rounded-[3.5rem]'
                }
                border border-white/[0.08] bg-j-panel/95 backdrop-blur-3xl p-6 relative overflow-hidden shadow-[0_0_100px_rgba(0,0,0,0.8)] flex flex-col items-center justify-center text-center group transition-all duration-500 hover:border-j-cyan/20
            `}>
                {/* Sci-Fi Corners */}
                <div className="absolute top-0 left-0 w-8 h-8 border-t-2 border-l-2 border-j-cyan/30 rounded-tl-3xl pointer-events-none opacity-40 group-hover:opacity-100 transition-opacity"></div>
                <div className="absolute top-0 right-0 w-8 h-8 border-t-2 border-r-2 border-j-cyan/30 rounded-tr-3xl pointer-events-none opacity-40 group-hover:opacity-100 transition-opacity"></div>
                <div className="absolute bottom-0 left-0 w-8 h-8 border-b-2 border-l-2 border-j-cyan/30 rounded-bl-3xl pointer-events-none opacity-40 group-hover:opacity-100 transition-opacity"></div>
                <div className="absolute bottom-0 right-0 w-8 h-8 border-b-2 border-r-2 border-j-cyan/30 rounded-br-3xl pointer-events-none opacity-40 group-hover:opacity-100 transition-opacity"></div>

                <div className="absolute inset-0 sci-fi-grid opacity-[0.2] pointer-events-none"></div>

                {/* Status Badge */}
                <div className="absolute top-6 left-6 flex items-center gap-2 px-3 py-1.5 bg-j-cyan/5 border border-j-cyan/10 rounded-lg pointer-events-none group-hover:bg-j-cyan/10 transition-all z-20">
                    <div className="w-1.5 h-1.5 bg-j-cyan rounded-full animate-ping"></div>
                    <span className="text-[9px] font-mono text-j-cyan font-bold tracking-[0.2em] uppercase">Visual Hub</span>
                    <div className="w-[1px] h-3 bg-j-cyan/20 mx-1"></div>
                    <span className="text-[8px] font-mono text-j-text-muted uppercase">Ready</span>
                </div>

                {/* Top Right Controls */}
                <div className="absolute top-6 right-6 flex gap-3 z-30">
                    <button
                        onClick={onToggleExpand}
                        className={`p-2.5 rounded-xl border transition-all duration-300 flex items-center justify-center
                            ${isExpanded
                                ? 'bg-j-cyan/20 border-j-cyan/50 text-j-cyan shadow-[0_0_20px_rgba(0,229,255,0.2)]'
                                : 'bg-white/5 border-white/10 text-j-text-muted hover:text-j-cyan hover:border-j-cyan/30 hover:bg-j-cyan/5'
                            }`}
                        title={isExpanded ? 'Minimize' : 'Expand'}
                    >
                        {isExpanded ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
                    </button>

                    {(generatedImage || hasDiagram) && !isVisualizing && (
                        <button
                            onClick={onReset}
                            className="px-4 py-2 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl text-[10px] font-mono text-j-text-muted hover:text-j-crimson hover:border-j-crimson/30 transition-all h-fit self-center font-bold uppercase tracking-widest"
                        >
                            Reset Hub
                        </button>
                    )}
                </div>

                {/* Main Content Area */}
                <div
                    className={`flex-1 w-full h-full relative overflow-hidden flex items-center justify-center
                        ${generatedImage && !isVisualizing && !isDiagramRendering ? 'cursor-grab active:cursor-grabbing' : ''}
                    `}
                    onWheel={handleWheel}
                    onMouseDown={handleMouseDown}
                    onMouseMove={handleMouseMove}
                    onMouseUp={handleMouseUp}
                    onMouseLeave={handleMouseUp}
                >
                    {(generatedImage || hasDiagram || isVisualizing || isDiagramRendering) && (
                        <div className="scanline"></div>
                    )}

                    {isVisualizing || isDiagramRendering ? (
                        <div className="flex flex-col items-center justify-center gap-6 animate-pulse">
                            <div className="relative">
                                <div className="w-24 h-24 border-b-2 border-j-cyan rounded-full animate-spin"></div>
                                <div className="absolute inset-0 flex items-center justify-center">
                                    <Zap size={32} className="text-j-cyan animate-pulse" />
                                </div>
                            </div>
                            <div className="flex flex-col items-center gap-2">
                                <h3 className="text-sm font-mono text-j-cyan tracking-[0.4em] uppercase font-bold text-glow">
                                    {isDiagramRendering ? 'Designing' : 'Materializing'}
                                </h3>
                                <div className="flex gap-2">
                                    {[0, 1, 2].map(i => (
                                        <div key={i} className="w-1 h-3 bg-j-cyan/50 rounded-full animate-pulse" style={{ animationDelay: `${i * 0.2}s` }}></div>
                                    ))}
                                </div>
                            </div>
                            <p className="text-[9px] font-mono text-j-text-muted uppercase tracking-[0.2em] max-w-[300px] opacity-60">
                                {isDiagramRendering ? 'Constructing Visual Logic...' : 'Interpreting Neural Synapses into Visual Data...'}
                            </p>
                        </div>
                    ) : generatedImage ? (
                        <div
                            className="transition-transform duration-75 ease-out will-change-transform"
                            style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, transformOrigin: 'center center' }}
                        >
                            <img
                                src={generatedImage}
                                alt="Generated AI"
                                className="max-w-[90vw] max-h-[80vh] object-contain rounded-[2rem] shadow-2xl pointer-events-none"
                            />
                        </div>
                    ) : diagramData ? (
                        <div className="w-full h-full relative" style={{ minHeight: '400px' }}>
                            <DiagramRenderer diagramData={diagramData} />
                        </div>
                    ) : parseError ? (
                        <div className="p-6 border border-red-500/30 bg-red-500/5 rounded-xl text-red-400 text-xs font-mono text-left overflow-auto max-h-full max-w-sm">
                            <p className="font-bold mb-2 uppercase tracking-widest opacity-70">Diagram Error</p>
                            <pre className="whitespace-pre-wrap">{parseError}</pre>
                            <p className="mt-4 opacity-50 italic">Ask AI to regenerate the diagram.</p>
                        </div>
                    ) : (
                        <div className="flex flex-col items-center">
                            <div className="w-16 h-16 rounded-full border border-dashed border-j-text-muted/30 flex items-center justify-center mb-6 group-hover:border-j-cyan/50 group-hover:rotate-45 transition-all duration-700">
                                <Layers className="text-j-text-muted group-hover:text-j-cyan" size={32} />
                            </div>
                            <h3 className="text-xl font-mono text-j-text-primary tracking-wider mb-4 leading-relaxed font-bold uppercase">
                                Visual Intelligence Hub
                            </h3>
                            <div className="space-y-2 text-j-text-secondary font-mono text-xs max-w-sm tracking-wide">
                                <p className="opacity-80">Images, Flowcharts, and Mindmaps will materialize here.</p>
                                <p className="text-j-cyan/60 font-medium">SYSTEM READY - AWAITING DATA INPUT</p>
                            </div>
                        </div>
                    )}
                </div>

                {/* Image Zoom Controls */}
                {generatedImage && !isVisualizing && !isDiagramRendering && (
                    <div className="absolute bottom-8 left-1/2 -translate-x-1/2 flex items-center gap-2 px-6 py-3 bg-black/60 backdrop-blur-xl border border-white/10 rounded-2xl z-30 animate-in slide-in-from-bottom-8 duration-700 shadow-[0_20px_50px_rgba(0,0,0,0.5)]">
                        <button onClick={() => setZoom(prev => Math.min(prev * 1.2, 5))} className="p-2.5 bg-white/5 hover:bg-j-cyan/10 rounded-xl text-j-text-muted hover:text-j-cyan transition-all border border-transparent hover:border-j-cyan/30" title="Zoom In">
                            <ZoomIn size={18} />
                        </button>
                        <div className="w-[1px] h-6 bg-white/10 mx-2"></div>
                        <div className="flex flex-col items-center">
                            <span className="text-[10px] font-mono text-j-cyan font-bold tracking-tighter">{Math.round(zoom * 100)}%</span>
                            <span className="text-[8px] font-mono text-j-text-muted uppercase tracking-widest opacity-50">Scale</span>
                        </div>
                        <div className="w-[1px] h-6 bg-white/10 mx-2"></div>
                        <button onClick={() => setZoom(prev => Math.max(prev / 1.2, 0.1))} className="p-2.5 bg-white/5 hover:bg-j-cyan/10 rounded-xl text-j-text-muted hover:text-j-cyan transition-all border border-transparent hover:border-j-cyan/30" title="Zoom Out">
                            <ZoomOut size={18} />
                        </button>
                        <button onClick={resetView} className="p-2.5 bg-white/5 hover:bg-j-amber/10 rounded-xl text-j-text-muted hover:text-j-amber transition-all border border-transparent hover:border-j-amber/30 ml-2" title="Reset View">
                            <RotateCcw size={18} />
                        </button>
                        <div className="hidden lg:flex items-center gap-2 ml-4 px-3 py-1.5 bg-j-cyan/5 rounded-lg border border-j-cyan/20">
                            <Move size={14} className="text-j-cyan animate-pulse" />
                            <span className="text-[9px] font-mono text-j-cyan/80 uppercase tracking-widest">Hold Left-Click to Pan</span>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default VisualHub;
