// ── useTextAgent Types ────────────────────────────────────────────────────────

import React from 'react';
import { Message } from '../../types';

export type SupportedChatProvider = 'google' | 'anthropic' | 'openai' | 'openrouter' | 'moonshot' | undefined;

export interface UseTextAgentProps {
    userProfile: any;
    markdownNotesPath: string;
    memories: any[];
    onImageGenerated?: (url: string) => void;
    onDiagramGenerated?: (html: string) => void;
    onDashboardUpdated?: (data: any) => void;
    onNotesUpdated?: (notes: any[]) => void;
    onTasksUpdated?: (tasks: any[]) => void;
    onMemoriesUpdated?: (memories: any[]) => void;
    onYouTubePlay?: (videoId: string) => void;
    thinkingEnabled: boolean;
    modelId: string;
    modelProvider?: SupportedChatProvider;
    addLog: (type: 'info' | 'success' | 'error' | 'warning' | 'tool', message: string, details?: any) => void;
    messages: Message[];
    setMessages: React.Dispatch<React.SetStateAction<Message[]>>;
}
