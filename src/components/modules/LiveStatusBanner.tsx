import React from 'react';
import { AlertTriangle, MicOff, RefreshCw, Settings } from 'lucide-react';
import { ClassifiedLiveError } from '../../lib/live-error-classifier';

interface LiveStatusBannerProps {
  lastConnectionError: ClassifiedLiveError | null;
  micStatus: 'ready' | 'missing' | 'denied';
  micNotice: string | null;
  audioInputDevices: Array<{ deviceId: string; label: string }>;
  selectedMicId: string;
  onSelectMic: (deviceId: string) => void;
  onRefreshMics: () => void;
  onRetryConnect: () => void;
  onOpenSettings: () => void;
}

export const LiveStatusBanner: React.FC<LiveStatusBannerProps> = ({
  lastConnectionError,
  micStatus,
  micNotice,
  audioInputDevices,
  selectedMicId,
  onSelectMic,
  onRefreshMics,
  onRetryConnect,
  onOpenSettings,
}) => {
  const showMicBanner = micStatus === 'missing' || micStatus === 'denied';
  if (!lastConnectionError && !showMicBanner) return null;

  return (
    <div className="px-3 pt-2 space-y-2 shrink-0">
      {lastConnectionError && (
        <div className="p-2.5 rounded-xl border border-red-500/25 bg-red-500/10 text-red-200 text-[11px] space-y-2">
          <div className="flex items-start gap-2">
            <AlertTriangle size={14} className="shrink-0 mt-0.5 text-red-400" />
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-red-100">{lastConnectionError.userMessage}</p>
              <p className="text-[10px] text-red-200/80 mt-0.5">{lastConnectionError.actionHint}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 pl-5">
            <button
              type="button"
              onClick={onRetryConnect}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 text-white text-[10px] font-medium transition-colors"
            >
              <RefreshCw size={11} />
              <span>Retry</span>
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-white/15 hover:bg-white/10 text-white/90 text-[10px] font-medium transition-colors"
            >
              <Settings size={11} />
              <span>Open Settings</span>
            </button>
          </div>
        </div>
      )}

      {showMicBanner && (
        <div className="p-2.5 rounded-xl border border-amber-500/25 bg-amber-500/10 text-amber-100 text-[11px] space-y-2">
          <div className="flex items-start gap-2">
            <MicOff size={14} className="shrink-0 mt-0.5 text-amber-400" />
            <div className="flex-1 min-w-0">
              <p className="font-semibold">
                {micNotice || (micStatus === 'denied'
                  ? 'Microphone permission denied — running in text-only mode.'
                  : 'No microphone detected — running in text-only mode.')}
              </p>
              <p className="text-[10px] text-amber-200/80 mt-0.5">
                {micStatus === 'denied'
                  ? 'Windows: Settings → Privacy & security → Microphone → Allow desktop apps to access your microphone.'
                  : 'Typed chat works normally. Connect a microphone and choose it below to use voice.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 pl-5">
            <select
              aria-label="Choose microphone"
              value={selectedMicId}
              onChange={(e) => onSelectMic(e.target.value)}
              className="flex-1 min-w-0 bg-black/40 border border-white/15 rounded-md px-2 py-1 text-[10px] text-white font-mono focus:outline-none"
            >
              <option value="">Choose microphone (Default)...</option>
              {audioInputDevices.map((dev) => (
                <option key={dev.deviceId} value={dev.deviceId}>
                  {dev.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={onRefreshMics}
              className="px-2 py-1 rounded-md border border-white/15 hover:bg-white/10 text-[10px] text-white/90 shrink-0"
            >
              Refresh
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
