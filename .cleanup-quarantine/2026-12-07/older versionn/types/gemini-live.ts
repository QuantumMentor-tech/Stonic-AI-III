import { Message } from '../types';

export interface SystemLog {
  id: string;
  timestamp: number;
  type: 'info' | 'success' | 'error' | 'warning' | 'tool';
  message: string;
  details?: any;
}

export interface AttachedFile {
  name: string;
  data: string;
  mimeType: string;
}

export interface AttachmentContextFile {
  name: string;
  mimeType: string;
  sizeKB: number;
  delivery: 'live-video' | 'preprocessed-context';
  contextSummary?: string;
}

export interface AttachmentContext {
  files: AttachmentContextFile[];
  promptText: string;
  contextSummary: string;
  generatedAt: number;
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
  onYouTubePlay?: (videoId: string) => void;
  attachedFiles?: AttachedFile[];
}
