import React, { useState, useRef } from 'react';
import { Settings, Mic, Video, Monitor, X, Play, Square, History, Terminal, Search, Brain, Info, Paperclip, Send, Trash2, FileText } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useGeminiLive } from './hooks/useGeminiLive';
import { DEFAULT_CONFIG, LiveConfig, FileAttachment, ChatMessage } from './types';
import { cn } from './lib/utils';

export default function App() {
  const [config, setConfig] = useState<LiveConfig>(DEFAULT_CONFIG);
  const [showSettings, setShowSettings] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [isCameraOn, setIsCameraOn] = useState(false);
  const [isScreenOn, setIsScreenOn] = useState(false);
  const [attachments, setAttachments] = useState<FileAttachment[]>([]);
  const [sessionHistory, setSessionHistory] = useState<ChatMessage[]>([]);
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  const {
    isConnected,
    isConnecting,
    messages,
    error,
    connect,
    disconnect,
    sendFiles,
    videoRef,
    screenRef
  } = useGeminiLive(config, sessionHistory);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;

    Array.from(files).forEach(file => {
      const reader = new FileReader();
      reader.onload = () => {
        const base64 = (reader.result as string).split(',')[1];
        setAttachments(prev => [...prev, {
          id: Math.random().toString(36).substring(7),
          file,
          base64,
          mimeType: file.type
        }]);
      };
      reader.readAsDataURL(file);
    });
  };

  const removeAttachment = (id: string) => {
    setAttachments(prev => prev.filter(a => a.id !== id));
  };

  const handleSendFiles = async () => {
    if (attachments.length === 0) return;
    await sendFiles(attachments);
    setAttachments([]);
  };

  const toggleCamera = async () => {
    if (isCameraOn) {
      if (videoRef.current && videoRef.current.srcObject) {
        (videoRef.current.srcObject as MediaStream).getTracks().forEach(t => t.stop());
        videoRef.current.srcObject = null;
      }
      setIsCameraOn(false);
    } else {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          setIsCameraOn(true);
        }
      } catch (err) {
        console.error("Camera access denied", err);
      }
    }
  };

  const toggleScreen = async () => {
    if (isScreenOn) {
      if (screenRef.current && screenRef.current.srcObject) {
        (screenRef.current.srcObject as MediaStream).getTracks().forEach(t => t.stop());
        screenRef.current.srcObject = null;
      }
      setIsScreenOn(false);
    } else {
      try {
        const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
        if (screenRef.current) {
          screenRef.current.srcObject = stream;
          setIsScreenOn(true);
        }
      } catch (err) {
        console.error("Screen access denied", err);
      }
    }
  };

  const saveToHistory = () => {
    if (messages.length > 0) {
      setSessionHistory(prev => [...prev, ...messages]);
    }
    disconnect();
  };

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white font-sans selection:bg-orange-500/30">
      {/* Header */}
      <header className="fixed top-0 left-0 right-0 h-16 border-b border-white/10 bg-black/50 backdrop-blur-xl z-50 flex items-center justify-between px-6">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-orange-500 to-red-600 flex items-center justify-center shadow-lg shadow-orange-500/20">
            <Brain className="w-5 h-5 text-white" />
          </div>
          <h1 className="text-lg font-semibold tracking-tight">Gemini Live <span className="text-orange-500 italic">Lab</span></h1>
        </div>

        <div className="flex items-center gap-2">
          <button 
            onClick={() => setShowHistory(!showHistory)}
            className={cn(
              "p-2 rounded-lg transition-colors flex items-center gap-2",
              showHistory ? "bg-orange-500/10 text-orange-500" : "text-white/70 hover:text-white hover:bg-white/5"
            )}
          >
            <History className="w-5 h-5" />
            {sessionHistory.length > 0 && <span className="w-2 h-2 rounded-full bg-orange-500" />}
          </button>
          <button 
            onClick={() => setShowSettings(!showSettings)}
            className="p-2 hover:bg-white/5 rounded-lg transition-colors text-white/70 hover:text-white"
          >
            <Settings className="w-5 h-5" />
          </button>
          <div className="h-6 w-[1px] bg-white/10 mx-2" />
          {isConnected ? (
            <button 
              onClick={saveToHistory}
              className="px-4 py-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-500 border border-red-500/20 rounded-full text-sm font-medium transition-all flex items-center gap-2"
            >
              <Square className="w-3.5 h-3.5 fill-current" /> End & Save
            </button>
          ) : (
            <button 
              onClick={connect}
              disabled={isConnecting}
              className="px-4 py-1.5 bg-orange-500 hover:bg-orange-600 text-white rounded-full text-sm font-medium transition-all flex items-center gap-2 shadow-lg shadow-orange-500/20 disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5 fill-current" /> {isConnecting ? 'Connecting...' : 'Start Session'}
            </button>
          )}
        </div>
      </header>

      <main className="pt-24 pb-32 px-6 max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column: Visual Inputs & Files */}
        <div className="lg:col-span-4 space-y-6">
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-widest text-white/40 flex items-center gap-2">
                <Video className="w-3.5 h-3.5" /> Camera Input
              </h2>
              <button 
                onClick={toggleCamera}
                className={cn(
                  "text-[10px] uppercase font-bold tracking-tighter px-2 py-0.5 rounded border transition-all",
                  isCameraOn ? "border-orange-500 text-orange-500 bg-orange-500/5" : "border-white/20 text-white/40 hover:border-white/40"
                )}
              >
                {isCameraOn ? 'Active' : 'Enable'}
              </button>
            </div>
            <div className="aspect-video bg-white/5 rounded-2xl border border-white/10 overflow-hidden relative group">
              <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
              {!isCameraOn && (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-white/20">
                  <Video className="w-12 h-12 mb-2 opacity-20" />
                  <p className="text-xs font-medium">Camera Offline</p>
                </div>
              )}
            </div>
          </section>

          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-widest text-white/40 flex items-center gap-2">
                <Monitor className="w-3.5 h-3.5" /> Screen Share
              </h2>
              <button 
                onClick={toggleScreen}
                className={cn(
                  "text-[10px] uppercase font-bold tracking-tighter px-2 py-0.5 rounded border transition-all",
                  isScreenOn ? "border-orange-500 text-orange-500 bg-orange-500/5" : "border-white/20 text-white/40 hover:border-white/40"
                )}
              >
                {isScreenOn ? 'Active' : 'Enable'}
              </button>
            </div>
            <div className="aspect-video bg-white/5 rounded-2xl border border-white/10 overflow-hidden relative">
              <video ref={screenRef} autoPlay playsInline muted className="w-full h-full object-cover" />
              {!isScreenOn && (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-white/20">
                  <Monitor className="w-12 h-12 mb-2 opacity-20" />
                  <p className="text-xs font-medium">Screen Share Offline</p>
                </div>
              )}
            </div>
          </section>

          {/* File Upload Section */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-widest text-white/40 flex items-center gap-2">
                <Paperclip className="w-3.5 h-3.5" /> File Attachments
              </h2>
              <button 
                onClick={() => fileInputRef.current?.click()}
                className="text-[10px] uppercase font-bold tracking-tighter px-2 py-0.5 rounded border border-white/20 text-white/40 hover:border-white/40 transition-all"
              >
                Add Files
              </button>
              <input 
                type="file" 
                ref={fileInputRef} 
                onChange={handleFileUpload} 
                multiple 
                className="hidden" 
              />
            </div>
            
            <div className="space-y-2">
              {attachments.length === 0 && (
                <div className="p-8 rounded-2xl border border-dashed border-white/10 flex flex-col items-center justify-center text-white/20">
                  <Paperclip className="w-8 h-8 mb-2 opacity-10" />
                  <p className="text-[10px] uppercase font-bold tracking-widest">No files staged</p>
                </div>
              )}
              {attachments.map(att => (
                <div key={att.id} className="flex items-center justify-between p-3 rounded-xl bg-white/5 border border-white/10">
                  <div className="flex items-center gap-3 overflow-hidden">
                    <FileText className="w-4 h-4 text-orange-500 shrink-0" />
                    <div className="truncate">
                      <p className="text-xs font-medium truncate">{att.file.name}</p>
                      <p className="text-[10px] text-white/30 uppercase">{(att.file.size / 1024).toFixed(1)} KB</p>
                    </div>
                  </div>
                  <button onClick={() => removeAttachment(att.id)} className="p-1 hover:bg-white/10 rounded-lg text-white/30 hover:text-red-500">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              {attachments.length > 0 && (
                <button 
                  onClick={handleSendFiles}
                  disabled={!isConnected}
                  className="w-full py-2 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white rounded-xl text-xs font-bold uppercase tracking-widest flex items-center justify-center gap-2 transition-all"
                >
                  <Send className="w-3.5 h-3.5" /> Send to Gemini
                </button>
              )}
            </div>
          </section>
        </div>

        {/* Right Column: Interaction & Transcript */}
        <div className="lg:col-span-8 flex flex-col h-[calc(100vh-12rem)]">
          <div className="flex-1 overflow-y-auto pr-4 space-y-6 scrollbar-hide">
            {messages.length === 0 && (
              <div className="h-full flex flex-col items-center justify-center text-center space-y-4 opacity-50">
                <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center">
                  <Mic className="w-8 h-8" />
                </div>
                <div>
                  <p className="text-lg font-medium">Start a session to talk</p>
                  <p className="text-sm">Gemini will listen and respond in real-time</p>
                </div>
              </div>
            )}
            
            {messages.map((msg) => (
              <motion.div 
                key={msg.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className={cn(
                  "flex flex-col gap-1",
                  msg.role === 'user' ? "items-end" : "items-start"
                )}
              >
                <div className={cn(
                  "max-w-[80%] p-4 rounded-2xl text-sm leading-relaxed",
                  msg.role === 'user' 
                    ? "bg-orange-500 text-white rounded-tr-none" 
                    : msg.role === 'system'
                    ? "bg-white/5 text-white/50 italic text-xs border border-white/5"
                    : "bg-white/10 text-white rounded-tl-none border border-white/10"
                )}>
                  {msg.type === 'file-upload' ? (
                    <div className="flex items-center gap-3">
                      <FileText className="w-5 h-5 opacity-50" />
                      <div>
                        <p className="font-bold">File Sent</p>
                        <p className="text-xs opacity-70">{msg.fileData?.name}</p>
                      </div>
                    </div>
                  ) : msg.text}
                </div>
                <span className="text-[10px] text-white/30 px-1">
                  {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </motion.div>
            ))}
          </div>

          {/* Visualizer / Active State */}
          <div className="mt-8 p-6 rounded-3xl bg-gradient-to-b from-white/10 to-transparent border border-white/10 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className={cn(
                "w-12 h-12 rounded-full flex items-center justify-center transition-all duration-500",
                isConnected ? "bg-orange-500 animate-pulse shadow-lg shadow-orange-500/50" : "bg-white/10"
              )}>
                <Mic className={cn("w-6 h-6", isConnected ? "text-white" : "text-white/30")} />
              </div>
              <div>
                <p className="text-sm font-bold uppercase tracking-widest">
                  {isConnected ? 'Listening...' : 'Microphone Idle'}
                </p>
                <p className="text-xs text-white/50">
                  {isConnected ? 'Real-time PCM 16kHz Streaming' : 'Start session to enable voice'}
                </p>
              </div>
            </div>

            <div className="flex gap-1">
              {[1, 2, 3, 4, 5].map((i) => (
                <motion.div
                  key={i}
                  animate={isConnected ? { height: [8, 24, 8] } : { height: 8 }}
                  transition={{ repeat: Infinity, duration: 0.5, delay: i * 0.1 }}
                  className="w-1 bg-orange-500/50 rounded-full"
                />
              ))}
            </div>
          </div>
        </div>
      </main>

      {/* History Sidebar */}
      <AnimatePresence>
        {showHistory && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowHistory(false)}
              className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              className="fixed top-0 right-0 bottom-0 w-full max-w-md z-[101] bg-[#111] border-l border-white/10 p-6 flex flex-col"
            >
              <div className="flex items-center justify-between mb-8">
                <h3 className="text-lg font-bold flex items-center gap-2">
                  <History className="w-5 h-5 text-orange-500" /> Session Memory
                </h3>
                <button onClick={() => setShowHistory(false)} className="p-2 hover:bg-white/5 rounded-full">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto space-y-4 pr-2">
                {sessionHistory.length === 0 && (
                  <div className="h-full flex flex-col items-center justify-center text-center opacity-30">
                    <History className="w-12 h-12 mb-4" />
                    <p className="text-sm font-medium">No saved history yet</p>
                    <p className="text-xs">End a session to save context</p>
                  </div>
                )}
                {sessionHistory.map((msg, i) => (
                  <div key={i} className={cn(
                    "p-3 rounded-xl border",
                    msg.role === 'user' ? "bg-orange-500/5 border-orange-500/20" : "bg-white/5 border-white/10"
                  )}>
                    <p className="text-[10px] font-bold uppercase tracking-widest mb-1 opacity-40">{msg.role}</p>
                    <p className="text-xs leading-relaxed">{msg.text}</p>
                  </div>
                ))}
              </div>

              <div className="pt-6 border-t border-white/5">
                <button 
                  onClick={() => setSessionHistory([])}
                  className="w-full py-3 rounded-xl border border-red-500/20 text-red-500 text-xs font-bold uppercase tracking-widest hover:bg-red-500/5 transition-all"
                >
                  Clear Memory
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Settings Modal */}
      <AnimatePresence>
        {showSettings && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowSettings(false)}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-md bg-[#1a1a1a] border border-white/10 rounded-3xl shadow-2xl overflow-hidden"
            >
              <div className="p-6 border-b border-white/5 flex items-center justify-between">
                <h3 className="text-lg font-bold flex items-center gap-2">
                  <Settings className="w-5 h-5 text-orange-500" /> Model Configuration
                </h3>
                <button onClick={() => setShowSettings(false)} className="p-2 hover:bg-white/5 rounded-full transition-colors">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-6 space-y-6">
                <div className="space-y-4">
                  <label className="text-xs font-bold uppercase tracking-widest text-white/40">Voice Persona</label>
                  <div className="grid grid-cols-3 gap-2">
                    {['Zephyr', 'Puck', 'Charon', 'Kore', 'Fenrir'].map((v) => (
                      <button
                        key={v}
                        onClick={() => setConfig({ ...config, voiceName: v as any })}
                        className={cn(
                          "px-3 py-2 rounded-xl text-xs font-medium border transition-all",
                          config.voiceName === v ? "border-orange-500 bg-orange-500/10 text-orange-500" : "border-white/10 text-white/50 hover:border-white/20"
                        )}
                      >
                        {v}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-4">
                  <label className="text-xs font-bold uppercase tracking-widest text-white/40">Capabilities</label>
                  <div className="space-y-2">
                    <ToggleItem 
                      icon={<Search className="w-4 h-4" />}
                      label="Google Search Grounding"
                      active={config.enableGoogleSearch}
                      onClick={() => setConfig({ ...config, enableGoogleSearch: !config.enableGoogleSearch })}
                    />
                    <ToggleItem 
                      icon={<Brain className="w-4 h-4" />}
                      label="Thinking Mode (Preview)"
                      active={config.enableThinking}
                      onClick={() => setConfig({ ...config, enableThinking: !config.enableThinking })}
                    />
                  </div>
                </div>

                <div className="pt-4">
                  <p className="text-[10px] text-white/30 leading-relaxed italic">
                    Note: History context is injected into the system instruction for the next session.
                  </p>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Error Toast */}
      <AnimatePresence>
        {error && (
          <motion.div 
            initial={{ opacity: 0, y: 50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 50 }}
            className="fixed bottom-8 left-1/2 -translate-x-1/2 z-[200] px-6 py-3 bg-red-500 text-white rounded-full shadow-xl flex items-center gap-3"
          >
            <Terminal className="w-4 h-4" />
            <span className="text-sm font-medium">{error}</span>
            <button onClick={() => window.location.reload()} className="text-xs underline font-bold">Retry</button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function StatusBadge({ label, active }: { label: string, active: boolean }) {
  return (
    <div className={cn(
      "px-3 py-2 rounded-xl border flex items-center justify-between transition-all",
      active ? "border-orange-500/30 bg-orange-500/5" : "border-white/5 bg-white/[0.02]"
    )}>
      <span className={cn("text-[10px] font-bold uppercase tracking-widest", active ? "text-orange-500" : "text-white/20")}>{label}</span>
      <div className={cn("w-1.5 h-1.5 rounded-full", active ? "bg-orange-500 animate-pulse" : "bg-white/10")} />
    </div>
  );
}

function ToggleItem({ icon, label, active, onClick }: { icon: React.ReactNode, label: string, active: boolean, onClick: () => void }) {
  return (
    <button 
      onClick={onClick}
      className="w-full p-3 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-between hover:bg-white/10 transition-all group"
    >
      <div className="flex items-center gap-3">
        <div className={cn("p-2 rounded-lg transition-colors", active ? "bg-orange-500/20 text-orange-500" : "bg-white/5 text-white/30")}>
          {icon}
        </div>
        <span className={cn("text-sm font-medium transition-colors", active ? "text-white" : "text-white/50")}>{label}</span>
      </div>
      <div className={cn(
        "w-10 h-5 rounded-full relative transition-all",
        active ? "bg-orange-500" : "bg-white/10"
      )}>
        <div className={cn(
          "absolute top-1 w-3 h-3 rounded-full bg-white transition-all",
          active ? "left-6" : "left-1"
         )} />
      </div>
    </button>
  );
}
