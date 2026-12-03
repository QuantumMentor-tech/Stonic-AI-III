import { Message } from '../types';
import { ActiveBackgroundRun } from '../lib/background-agent-gateway';
import { VoiceAssistantMode } from '../config/voice-assistant-mode';

export type VoiceSessionBootstrapState = 'fresh' | 'resumed' | 'fallback_rehydrated';

export type DelegationDispatchResult =
  | {
      accepted: true;
      runId: string;
      startedAt: number;
      deduplicated?: boolean;
    }
  | {
      accepted: false;
      reason: 'duplicate';
      runId: string;
      startedAt: number;
      message: string;
    }
  | {
      accepted: false;
      reason: 'busy';
      message: string;
      activeRunIds?: string[];
    };

export interface SystemLog {
  id: string;
  timestamp: number;
  type: 'info' | 'success' | 'error' | 'warning' | 'tool';
  message: string;
  details?: any;
}

export interface UseGeminiLiveProps {
  onSpeakingChanged?: (isSpeaking: boolean) => void;
  onImageGenerated?: (imageUrl: string) => void;
  memories?: any[];
  onMemoriesUpdated?: (memories: any[]) => void;
  userProfile?: any;
  onDiagramGenerated?: (code: string) => void;
  onVisualizingChanged?: (isVisualizing: boolean) => void;
  vaultInfo?: any;
  initialHistory?: any[];
  onDashboardUpdated?: (data: { headlines: string[], weather: any }) => void;
  onNotesUpdated?: (notes: any[]) => void;
  onTasksUpdated?: (tasks: any[]) => void;
  onYouTubePlay?: (videoId: string) => void;
  attachedFiles?: { name: string, data: string, mimeType: string, path?: string }[];
  mainAssistantModelId?: string;
  markdownNotesPath?: string;
  onDelegateTask?: (
    taskDescription: string,
    options?: { source?: 'voice_delegation' | 'direct_text' }
  ) => Promise<DelegationDispatchResult | "ERROR_LIMIT_REACHED" | "ERROR_ACCESS_DENIED" | null>;
  stopOpenRouterChat?: (runId?: string) => void;
  activeBackgroundRuns?: ActiveBackgroundRun[];
  voiceAssistantMode?: VoiceAssistantMode;
}
