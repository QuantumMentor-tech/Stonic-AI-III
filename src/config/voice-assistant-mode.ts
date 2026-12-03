export type VoiceAssistantMode = 'unified';

export const DEFAULT_VOICE_ASSISTANT_MODE: VoiceAssistantMode = 'unified';

export const isVoiceAssistantMode = (value: unknown): value is VoiceAssistantMode =>
  value === 'unified';

export const normalizeVoiceAssistantMode = (_value: unknown): VoiceAssistantMode =>
  'unified';

export const getVoiceAssistantModeLabel = (_mode: VoiceAssistantMode): string =>
  'Unified Voice Assistant';
