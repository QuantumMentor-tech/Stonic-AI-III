import React, { useState, useRef, useEffect, useCallback } from 'react';
import ReactDOM from 'react-dom';
import { ChevronLeft, ChevronRight, RotateCw, Maximize2, Minimize2, Globe } from 'lucide-react';

const DEFAULT_URL  = 'https://www.worldmonitor.app';
const COMPACT_ZOOM = 0.225;

// Injected into webview after dom-ready to replace the white scrollbar
const DARK_SCROLLBAR_JS = `(function(){
    const s = document.createElement('style');
    s.textContent = \`
        ::-webkit-scrollbar { width: 4px !important; height: 4px !important; }
        ::-webkit-scrollbar-track { background: #07090c !important; }
        ::-webkit-scrollbar-thumb { background: #1e2d40 !important; border-radius: 4px !important; }
        ::-webkit-scrollbar-thumb:hover { background: rgba(0,229,255,0.3) !important; }
        html { scrollbar-width: thin !important; scrollbar-color: #1e2d40 #07090c !important; }
    \`;
    document.head.appendChild(s);
})();`;

const RadarMap = () => {
    const [isExpanded,    setIsExpanded]    = useState(false);
    const [inputUrl,      setInputUrl]      = useState(DEFAULT_URL);
    const [canGoBack,     setCanGoBack]     = useState(false);
    const [canGoForward,  setCanGoForward]  = useState(false);
    const [isLoading,     setIsLoading]     = useState(true);

    const wvRef       = useRef<HTMLElement | null>(null);
    const compactRef  = useRef<HTMLDivElement>(null);
    const fullRef     = useRef<HTMLDivElement>(null);

    // Create singleton webview once on mount
    useEffect(() => {
        const wv = document.createElement('webview') as any;
        wv.src = DEFAULT_URL;
        wv.setAttribute('allowpopups', 'true');
        wv.style.width = '100%';
        wv.style.height = '100%';
        wv.style.border = 'none';
        
        wvRef.current = wv;

        const syncNav = () => {
            setCanGoBack(wv.canGoBack?.() ?? false);
            setCanGoForward(wv.canGoForward?.() ?? false);
        };
        const onNav = (e: any) => { setInputUrl(e.url); syncNav(); };

        wv.addEventListener('did-navigate',         onNav);
        wv.addEventListener('did-navigate-in-page', (e: any) => { if (e.isMainFrame) onNav(e); });
        wv.addEventListener('did-start-loading',    () => setIsLoading(true));
        wv.addEventListener('did-stop-loading',     () => { setIsLoading(false); syncNav(); });
        wv.addEventListener('dom-ready',            () => {
            wv.executeJavaScript?.(DARK_SCROLLBAR_JS).catch(() => {});
            try { 
                wv.setZoomFactor?.(wv.dataset.expanded === 'true' ? 1 : COMPACT_ZOOM); 
            } catch(e) {}
        });

        // Initialize to compact view
        if (compactRef.current) {
            compactRef.current.appendChild(wv);
        }

        return () => { wv.remove(); };
    }, []);

    // Handle moving the webview DOM node between containers
    useEffect(() => {
        const wv = wvRef.current as any;
        if (!wv) return;
        wv.dataset.expanded = isExpanded ? 'true' : 'false';

        if (isExpanded) {
            if (fullRef.current) {
                fullRef.current.appendChild(wv);
            }
            try { wv.setZoomFactor?.(1); } catch (e) {}
        } else {
            if (compactRef.current) {
                compactRef.current.appendChild(wv);
            }
            try { wv.setZoomFactor?.(COMPACT_ZOOM); } catch (e) {}
        }
    }, [isExpanded]);

    const navigate = (raw: string) => {
        let url = raw.trim();
        if (url && !url.startsWith('http://') && !url.startsWith('https://')) url = 'https://' + url;
        const wv = wvRef.current as any;
        if (wv && url) { wv.src = url; setInputUrl(url); }
    };
    const goBack    = () => (wvRef.current as any)?.goBack?.();
    const goForward = () => (wvRef.current as any)?.goForward?.();
    const reload    = () => (wvRef.current as any)?.reload?.();

    /* ── Fullscreen browser chrome ── */
    const FullChrome = () => (
        <div className="flex items-center gap-2 px-4 shrink-0 border-b border-j-cyan/20"
             style={{ height: 44, background: '#07090c' }}>

            <div className="flex items-center gap-2 mr-2 shrink-0">
                <div className={`w-2 h-2 rounded-full animate-pulse shadow-[0_0_6px_currentColor] ${isLoading ? 'bg-yellow-400' : 'bg-j-cyan'}`} />
                <span className="text-[10px] font-mono font-bold text-j-cyan tracking-[0.2em] uppercase">
                    Cortexa Browser
                </span>
            </div>

            <button onClick={goBack} disabled={!canGoBack}
                className={`p-1.5 rounded-lg border transition-all ${canGoBack ? 'border-j-cyan/30 text-j-cyan hover:bg-j-cyan/10' : 'border-white/5 text-white/20 cursor-default'}`}>
                <ChevronLeft size={14} />
            </button>
            <button onClick={goForward} disabled={!canGoForward}
                className={`p-1.5 rounded-lg border transition-all ${canGoForward ? 'border-j-cyan/30 text-j-cyan hover:bg-j-cyan/10' : 'border-white/5 text-white/20 cursor-default'}`}>
                <ChevronRight size={14} />
            </button>
            <button onClick={reload}
                className={`p-1.5 rounded-lg border border-j-cyan/20 text-j-cyan/60 hover:text-j-cyan hover:bg-j-cyan/10 transition-all ${isLoading ? 'animate-spin' : ''}`}>
                <RotateCw size={13} />
            </button>

            <div className="flex-1 flex items-center gap-2 bg-white/5 border border-white/10 rounded-lg px-3 py-1.5 min-w-0 focus-within:border-j-cyan/40 transition-colors">
                <Globe size={11} className="text-j-cyan/40 shrink-0" />
                <input
                    type="text"
                    value={inputUrl}
                    onChange={e => setInputUrl(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') navigate(inputUrl); }}
                    onFocus={e => e.target.select()}
                    className="flex-1 bg-transparent outline-none text-[12px] font-mono text-white/70 min-w-0"
                    placeholder="Enter URL and press Enter…"
                    spellCheck={false}
                />
            </div>

            <button onClick={() => setIsExpanded(false)}
                className="p-1.5 rounded-lg border border-white/10 text-white/40 hover:text-j-cyan hover:border-j-cyan/40 transition-all ml-1">
                <Minimize2 size={13} />
            </button>
        </div>
    );

    return (
        <>
            {/* ── Compact card in sidebar ── */}
            <div className="relative w-full overflow-hidden rounded-2xl border border-j-cyan/20 shadow-[0_0_20px_rgba(0,229,255,0.05)] group flex flex-col"
                 style={{ height: 300, background: '#07090c' }}>

                <div className="absolute top-2 left-3 z-20 pointer-events-none flex items-center gap-1.5">
                    <div className="w-1.5 h-1.5 rounded-full bg-j-cyan animate-pulse shadow-[0_0_5px_#00E5FF]" />
                    <span className="text-[9px] font-mono font-bold text-j-cyan tracking-widest uppercase">
                        Global Data Stream
                    </span>
                </div>

                <button
                    onClick={() => setIsExpanded(true)}
                    className="absolute top-2 right-2 z-20 p-1.5 rounded-lg bg-black/70 border border-j-cyan/30 text-j-cyan opacity-0 group-hover:opacity-100 transition-opacity hover:bg-j-cyan/10"
                    title="Expand"
                >
                    <Maximize2 size={12} />
                </button>

                {/* Container for webview DOM node insertion via ref */}
                <div ref={compactRef} className="w-full flex-1 min-h-0" />
            </div>

            {/* ── Fullscreen portal (VisualHub pattern) ── */}
            {isExpanded && ReactDOM.createPortal(
                <div className="fixed inset-x-0 bottom-0 z-[200] flex flex-col"
                     style={{ top: 44, background: '#07090c' }}>
                    <FullChrome />
                    {/* Container for webview DOM node insertion via ref */}
                    <div ref={fullRef} className="w-full flex-1 min-h-0 relative" />
                </div>,
                document.body
            )}
        </>
    );
};

export default RadarMap;
