import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, MicOff, RefreshCw, ShieldAlert, Volume2, ExternalLink } from 'lucide-react';

interface MicrophoneSectionProps {
  micStatus: 'ready' | 'missing' | 'denied';
  audioInputDevices: Array<{ deviceId: string; label: string }>;
  selectedMicId: string;
  onSelectMic: (deviceId: string) => void;
  onRefreshMics: () => Promise<any>;
  playClick: () => void;
}

const MicrophoneSection: React.FC<MicrophoneSectionProps> = ({
  micStatus,
  audioInputDevices,
  selectedMicId,
  onSelectMic,
  onRefreshMics,
  playClick,
}) => {
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [level, setLevel] = useState(0);
  const [testError, setTestError] = useState<string | null>(null);

  const testStreamRef = useRef<MediaStream | null>(null);
  const testCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);

  const stopMicTest = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (testStreamRef.current) {
      testStreamRef.current.getTracks().forEach((track) => {
        try { track.stop(); } catch {}
      });
      testStreamRef.current = null;
    }
    if (testCtxRef.current) {
      try { void testCtxRef.current.close(); } catch {}
      testCtxRef.current = null;
    }
    setIsTesting(false);
    setLevel(0);
  }, []);

  useEffect(() => {
    return () => {
      stopMicTest();
    };
  }, [stopMicTest]);

  const handleRefresh = async () => {
    playClick();
    setIsRefreshing(true);
    try {
      await onRefreshMics();
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleToggleTest = async () => {
    playClick();
    if (isTesting) {
      stopMicTest();
      return;
    }

    setTestError(null);
    try {
      const constraint: MediaTrackConstraints | boolean = selectedMicId
        ? { deviceId: { exact: selectedMicId } }
        : true;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: constraint });
      testStreamRef.current = stream;

      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioCtx();
      testCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);

      const data = new Uint8Array(analyser.frequencyBinCount);
      setIsTesting(true);

      const tick = () => {
        if (!testStreamRef.current) return;
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const avg = sum / (data.length || 1);
        setLevel(Math.min(100, Math.round((avg / 128) * 100)));
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch (err: any) {
      stopMicTest();
      const name = String(err?.name || '').toLowerCase();
      if (name === 'notallowederror' || name === 'permissiondeniederror') {
        setTestError('Microphone permission is blocked by Windows or the browser.');
      } else {
        setTestError('No microphone available to test.');
      }
      void onRefreshMics();
    }
  };

  const openWindowsPrivacy = async () => {
    playClick();
    const electronAPI = (window as any).electronAPI;
    await electronAPI?.invoke?.('open-windows-mic-privacy');
  };

  const deviceCount = audioInputDevices.length;
  const isDenied = micStatus === 'denied';
  const hasDevices = deviceCount > 0 && micStatus !== 'missing';

  const statusBadge = isDenied ? (
    <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-red-500/15 text-red-300 border border-red-500/30">
      <ShieldAlert size={11} />
      Permission blocked
    </span>
  ) : hasDevices ? (
    <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
      <Mic size={11} />
      Microphone detected ({deviceCount})
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
      <MicOff size={11} />
      No microphone detected
    </span>
  );

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-medium text-white">Microphone</h3>
          <p className="text-[11px] text-white/40 mt-1">Typed chat works without a microphone.</p>
        </div>
        {statusBadge}
      </div>

      <div className="p-4 rounded-xl border border-white/5 bg-white/[0.01] space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-medium text-white/90">Audio Input Device</h4>
            <p className="text-[10px] text-white/40 mt-1">
              Selected device is saved automatically and used when starting voice sessions.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleRefresh()}
            disabled={isRefreshing}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 text-[11px] text-white/80 hover:bg-white/5 transition-colors disabled:opacity-50"
          >
            <RefreshCw size={12} className={isRefreshing ? 'animate-spin' : ''} />
            <span>{isRefreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>
        </div>

        <select
          aria-label="Choose microphone"
          value={selectedMicId}
          onChange={(e) => {
            if (isTesting) stopMicTest();
            onSelectMic(e.target.value);
          }}
          className="w-full bg-transparent border border-white/10 rounded-lg px-3 py-2 text-white text-xs font-mono focus:outline-none focus:border-white/30 focus:bg-white/[0.03] transition-all"
        >
          <option value="" className="bg-[#0a0a0a]">
            Choose microphone (Default)
          </option>
          {audioInputDevices.map((dev) => (
            <option key={dev.deviceId} value={dev.deviceId} className="bg-[#0a0a0a]">
              {dev.label}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => void handleToggleTest()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 bg-white/[0.04] hover:bg-white/10 text-white text-[11px] font-medium transition-colors"
          >
            <Volume2 size={13} />
            <span>{isTesting ? 'Stop test' : 'Test microphone'}</span>
          </button>

          <div className="flex-1 h-2 rounded-full bg-white/5 overflow-hidden border border-white/5">
            <div
              className="h-full bg-emerald-400 transition-all duration-75"
              style={{ width: `${isTesting ? level : 0}%` }}
            />
          </div>
          <span className="text-[10px] font-mono text-white/40 w-8 text-right">
            {isTesting ? `${level}%` : '—'}
          </span>
        </div>

        {testError && (
          <p className="text-[11px] text-amber-300">{testError}</p>
        )}
      </div>

      {isDenied && (
        <div className="p-4 rounded-xl border border-red-500/20 bg-red-500/5 space-y-3">
          <p className="text-xs font-medium text-red-200">
            Microphone access is blocked on Windows.
          </p>
          <p className="text-[11px] text-red-200/70 leading-relaxed">
            Allow desktop apps to access your microphone in Windows Privacy settings, then click Refresh.
          </p>
          <button
            type="button"
            onClick={() => void openWindowsPrivacy()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-medium transition-colors"
          >
            <ExternalLink size={12} />
            <span>Open Windows microphone privacy settings</span>
          </button>
        </div>
      )}
    </div>
  );
};

export default MicrophoneSection;
