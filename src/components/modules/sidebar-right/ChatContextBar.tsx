import React from 'react';
import { BrainCircuit, Sparkles } from 'lucide-react';
import { ConnectionStatus } from '../../../types';

interface ChatContextBarProps {
  chatContextUsage: number;
  chatContextLimit: number;
  bootstrapContextUsage: number;
  bootstrapContextLimit: number;
  voiceContextUsage: number;
  voiceContextLimit: number;
  voiceBootstrapMetrics: {
    totalTokens: number;
    memoryTokens: number;
    replayTokens: number;
    replayTurns: number;
  };
  voiceSessionBootstrapState: 'fresh' | 'resumed' | 'fallback_rehydrated';
  liveCompressionTriggerTokens: number;
  liveCompressionTargetTokens: number;
  mainAssistantModelLabel: string;
  childAgentModelLabel: string;
  currentUser?: { email: string; mode: string; plan: string; status: string; subscription_end?: string } | null;
  status: ConnectionStatus;
  currentWidth: number;
  playClick: () => void;
}

const ChatContextBar: React.FC<ChatContextBarProps> = ({
  mainAssistantModelLabel,
  childAgentModelLabel,
  status,
  currentWidth,
}) => {
  if (currentWidth < 180) return null;

  const statusLabel = status === ConnectionStatus.CONNECTED
    ? 'Live Session Ready'
    : status === ConnectionStatus.CONNECTING
      ? 'Connecting...'
      : 'Auto-connect on send';

  return (
    <div className="px-5 pb-3 py-2">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="flex h-6 w-6 items-center justify-center rounded-md border border-white/10 bg-white/5 text-j-cyan">
            <BrainCircuit size={12} />
          </div>
          <div className="flex flex-col">
            <span className="text-[10px] font-medium text-white/50 leading-none mb-1">Main Assistant</span>
            <span className="text-[13px] font-semibold text-white/90 leading-none tracking-tight">
              {mainAssistantModelLabel}
            </span>
          </div>
        </div>

        <div className="hidden md:flex items-center gap-1.5 rounded-md border border-j-cyan/20 bg-j-cyan/5 px-2 py-1 text-[9px] font-medium tracking-wide text-j-cyan/80">
          <Sparkles size={10} />
          {statusLabel}
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2 text-[10px] uppercase tracking-[0.18em] text-white/35">
        <span className="rounded-full border border-white/10 bg-white/[0.03] px-2 py-1">
          Child Agent: {childAgentModelLabel}
        </span>
      </div>
    </div>
  );
};

export default ChatContextBar;
