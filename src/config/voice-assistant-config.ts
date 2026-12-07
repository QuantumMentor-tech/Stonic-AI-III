import {
  getGeminiTools,
  getVoiceUnifiedGeminiTools,
} from '../ai-tools';
import { VoiceAssistantMode } from './voice-assistant-mode';
import {
  getVoiceAssistantPrompt,
} from './voice-assistant-prompts';

type VoicePromptArgs = {
  userProfile: any;
  initialHistory: any[];
  thinkingEnabled: boolean;
  verifiedNotesPath: string;
  memories: any[];
  skills: Array<{ name: string; description: string }>;
  recentHistory?: string;
  bootstrapContent?: {
    user?: string;
    memory?: string;
    dailyLogToday?: string;
    dailyLogYesterday?: string;
    todayDate?: string;
  };
  soulBlock?: string;
};

export const getVoiceAssistantTools = (_mode?: VoiceAssistantMode) => {
  return getVoiceUnifiedGeminiTools();
};

export const getVoiceAssistantSystemInstruction = (
  _mode: VoiceAssistantMode,
  args: VoicePromptArgs & { bootstrapContent?: any }
) => {
  return getVoiceAssistantPrompt(
    args.userProfile,
    args.initialHistory,
    args.thinkingEnabled,
    args.verifiedNotesPath,
    args.memories,
    args.skills,
    args.bootstrapContent,
    args.recentHistory,
    args.soulBlock || ''
  );
};

export const getChatbotTools = () => {
  return getGeminiTools();
};
