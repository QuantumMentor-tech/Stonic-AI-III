import React, { useEffect, useRef, useState } from 'react';
import { X, Minus, RefreshCw, ChevronLeft, ChevronRight, Globe, Lock, Search, ExternalLink } from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}

interface EmbeddedBrowserProps {
    initialUrl?: string;
    onClose?: () => void;
}

const EmbeddedBrowser: React.FC<EmbeddedBrowserProps> = ({ initialUrl = 'https://www.google.com', onClose }) => {
    const webviewRef = useRef<any>(null);
    const [url, setUrl] = useState(initialUrl);
    const [inputUrl, setInputUrl] = useState(initialUrl);
    const [canGoBack, setCanGoBack] = useState(false);
    const [canGoForward, setCanGoForward] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [title, setTitle] = useState('Neural Browser');

    const getParam = (name: string) => {
        const searchParams = new URLSearchParams(window.location.search);
        if (searchParams.has(name)) return searchParams.get(name);
        
        const hash = window.location.hash.substring(1);
        const hashParams = new URLSearchParams(hash);
        return hashParams.get(name);
    };

    const isNativeWindow = getParam('mode') === 'browser';

    useEffect(() => {
        const webview = webviewRef.current;
        if (!webview) return;

        const handleNavigate = (e: any) => {
            const newUrl = e.url;
            setUrl(newUrl);
            setInputUrl(newUrl);
            setCanGoBack(webview.canGoBack());
            setCanGoForward(webview.canGoForward());
        };

        const handleLoadingStart = () => setIsLoading(true);
        const handleLoadingStop = () => {
            setIsLoading(false);
            setTitle(webview.getTitle() || 'Neural Browser');
        };

        webview.addEventListener('did-navigate', handleNavigate);
        webview.addEventListener('did-navigate-in-page', handleNavigate);
        webview.addEventListener('did-start-loading', handleLoadingStart);
        webview.addEventListener('did-stop-loading', handleLoadingStop);

        // SYNC Listeners: When AI navigates in background, update this view
        const cleanup = (window as any).electronAPI.on('neural-browser-sync', (newUrl: string) => {
            if (webviewRef.current && webviewRef.current.getURL() !== newUrl) {
                webviewRef.current.loadURL(newUrl);
            }
        });

        return () => {
            webview.removeEventListener('did-navigate', handleNavigate);
            webview.removeEventListener('did-navigate-in-page', handleNavigate);
            webview.removeEventListener('did-start-loading', handleLoadingStart);
            webview.removeEventListener('did-stop-loading', handleLoadingStop);
            cleanup();
        };
    }, []);

    const handleBack = () => webviewRef.current?.goBack();
    const handleForward = () => webviewRef.current?.goForward();
    const handleReload = () => webviewRef.current?.reload();
    
    const handleUrlSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        let targetUrl = inputUrl.trim();
        if (!targetUrl.startsWith('http')) {
            targetUrl = `https://${targetUrl}`;
        }
        webviewRef.current?.loadURL(targetUrl);
    };

    const handleClose = () => {
        if (isNativeWindow) {
            (window as any).electronAPI.invoke('close-window');
        } else if (onClose) {
            onClose();
        }
    };

    return (
        <div 
            className={cn(
                "h-screen w-screen flex flex-col bg-[#050608]/95 backdrop-blur-3xl border shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-500",
                "border-white/10 ring-1 ring-j-cyan/20",
                isNativeWindow ? "rounded-none" : "rounded-2xl"
            )}
        >
            {/* Cinematic Scanline Overlay */}
            <div className="absolute inset-0 pointer-events-none z-50 opacity-[0.03] bg-scanline pointer-events-none" />
            
            {/* Neural Header / Drag Bar */}
            <div 
                style={{ WebkitAppRegion: 'drag' } as any}
                className="flex flex-col gap-2 px-4 py-3 bg-gradient-to-b from-white/10 to-transparent border-b border-white/5 cursor-move relative overflow-hidden group/header"
            >
                {/* Visual Glow Effect */}
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full h-[1px] bg-gradient-to-r from-transparent via-j-cyan to-transparent opacity-30 group-hover/header:opacity-100 transition-opacity duration-1000" />
                
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="flex gap-1.5 items-center no-drag" style={{ WebkitAppRegion: 'no-drag' } as any}>
                            <div className="w-3 h-3 rounded-full bg-[#ff5f57] shadow-[0_0_10px_rgba(255,95,87,0.4)] hover:brightness-125 cursor-pointer transition-all" />
                            <div className="w-3 h-3 rounded-full bg-[#ffbd2e] shadow-[0_0_10px_rgba(255,189,46,0.4)] hover:brightness-125 cursor-pointer transition-all" />
                            <div className="w-3 h-3 rounded-full bg-[#28c940] shadow-[0_0_10px_rgba(40,201,64,0.4)] hover:brightness-125 cursor-pointer transition-all" />
                        </div>
                        <div className="h-4 w-px bg-white/10 mx-1" />
                        <span className="text-[10px] font-black text-white/90 tracking-[0.3em] uppercase flex items-center gap-2 drop-shadow-glow">
                           <Globe size={12} className={cn("text-j-cyan", isLoading && "animate-spin-slow")} />
                           {title.length > 40 ? title.substring(0, 40) + '...' : title}
                        </span>
                    </div>

                    <div className="flex items-center gap-1 no-drag" style={{ WebkitAppRegion: 'no-drag' } as any}>
                        <button
                            onClick={() => (window as any).electronAPI.invoke('minimize-window')}
                            className="p-1.5 hover:bg-white/5 rounded-md text-white/40 hover:text-white transition-colors"
                        >
                            <Minus size={16} />
                        </button>
                        <button
                            onClick={handleClose}
                            className="p-1.5 hover:bg-j-crimson/20 rounded-md text-white/40 hover:text-j-crimson transition-colors"
                        >
                            <X size={16} />
                        </button>
                    </div>
                </div>

                {/* Navigation & Address Bar */}
                <div className="flex items-center gap-4 no-drag mt-1" style={{ WebkitAppRegion: 'no-drag' } as any}>
                    <div className="flex items-center gap-1.5">
                        <button 
                            disabled={!canGoBack}
                            onClick={handleBack}
                            className="p-2 rounded-xl hover:bg-white/10 text-white/60 disabled:opacity-20 transition-all hover:text-j-cyan active:scale-90"
                        >
                            <ChevronLeft size={20} />
                        </button>
                        <button 
                            disabled={!canGoForward}
                            onClick={handleForward}
                            className="p-2 rounded-xl hover:bg-white/10 text-white/60 disabled:opacity-20 transition-all hover:text-j-cyan active:scale-90"
                        >
                            <ChevronRight size={20} />
                        </button>
                        <button 
                            onClick={handleReload}
                            className={cn("p-2 rounded-xl hover:bg-white/10 text-white/60 transition-all hover:text-j-cyan active:scale-90", isLoading && "text-j-cyan")}
                        >
                            <RefreshCw size={18} className={cn(isLoading && "animate-spin")} />
                        </button>
                    </div>

                    <form onSubmit={handleUrlSubmit} className="flex-1 flex items-center gap-3 px-4 py-2 bg-white/[0.03] border border-white/5 rounded-2xl focus-within:border-j-cyan/30 focus-within:bg-white/[0.05] transition-all group/input shadow-inner">
                        <Lock size={14} className={cn("transition-colors", url.startsWith('https') ? "text-emerald-400/50" : "text-amber-400/50")} />
                        <input 
                            type="text" 
                            value={inputUrl}
                            onChange={(e) => setInputUrl(e.target.value)}
                            className="flex-1 bg-transparent border-none text-[11px] font-medium text-white/80 focus:outline-none placeholder:text-white/10"
                            placeholder="Connect to Neural Network..."
                        />
                        <div className="flex items-center gap-2">
                             {isLoading && <div className="w-1.5 h-1.5 rounded-full bg-j-cyan animate-pulse shadow-[0_0_8px_#00E5FF]" />}
                             <Search size={14} className="text-white/20 group-focus-within:text-j-cyan transition-colors" />
                        </div>
                    </form>

                    <button 
                        onClick={() => (window as any).electronAPI.invoke('open-external-link', url)}
                        className="p-2 rounded-xl hover:bg-white/10 text-white/60 transition-all hover:text-j-cyan"
                        title="Decentralized Link"
                    >
                        <ExternalLink size={18} />
                    </button>
                </div>
            </div>

            {/* Browser Core */}
            <div className="relative flex-1 bg-white">
                <webview
                    ref={webviewRef}
                    className="w-full h-full"
                    src={url}
                    allowpopups={true}
                    useragent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
                />
            </div>

            {/* Neural Footer */}
            <div className="px-4 py-2.5 bg-[#0a0c10] flex items-center justify-between border-t border-white/5">
                <div className="flex items-center gap-5 text-[9px] text-white/40 font-black uppercase tracking-[0.25em]">
                    <span className="flex items-center gap-2">
                        <span className="relative flex h-2 w-2">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-j-cyan opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-j-cyan"></span>
                        </span>
                        Neural Connection Stable
                    </span>
                    <span className="opacity-10">|</span>
                    <span className="text-white/20 hover:text-j-cyan transition-colors cursor-default">46-Tool Automation Engine</span>
                </div>
                <div className="flex items-center gap-4">
                    <div className="flex -space-x-1">
                        <div className="w-4 h-4 rounded-full border border-[#050608] bg-j-cyan/20 blur-[1px]" />
                        <div className="w-4 h-4 rounded-full border border-[#050608] bg-j-blue/20 blur-[1px]" />
                        <div className="w-4 h-4 rounded-full border border-[#050608] bg-j-purple/20 blur-[1px]" />
                    </div>
                    <div className="w-32 h-1 bg-white/5 rounded-full overflow-hidden">
                        <div className={cn("h-full bg-gradient-to-r from-j-cyan via-j-blue to-j-purple transition-all duration-700 ease-out", isLoading ? "w-4/5 animate-pulse" : "w-full")} />
                    </div>
                </div>
            </div>
        </div>
    );
};

export default EmbeddedBrowser;
