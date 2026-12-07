import React from 'react';
import { AlertTriangle, RefreshCw, Settings } from 'lucide-react';
import { ClassifiedLiveError } from '../../lib/live-error-classifier';

interface LiveStatusBannerProps {
  lastConnectionError: ClassifiedLiveError | null;
  onRetryConnect: () => void;
  onOpenSettings: () => void;
}

export const LiveStatusBanner: React.FC<LiveStatusBannerProps> = ({
  lastConnectionError,
  onRetryConnect,
  onOpenSettings,
}) => {
  if (!lastConnectionError) return null;

  return (
    <div className="px-3 pt-2 shrink-0">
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
    </div>
  );
};
