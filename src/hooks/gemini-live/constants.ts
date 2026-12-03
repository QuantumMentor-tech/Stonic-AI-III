// useGeminiLive constants
// Centralized config values for Voice AI session management.

export const CHAT_CONTEXT_TOKEN_BUDGET = 500000;
export const VOICE_CONTEXT_TOKEN_BUDGET = 9000; // Legacy - kept for backward compat

// Gemini 3.1 Flash Live Preview is a non-native-audio Live model.
// Official Live API docs list a 32k context window for non-native-audio models,
// so we stay comfortably below that limit.
export const VOICE_CONTEXT_BUDGET_GEMINI = 24000;
export const VOICE_BOOTSTRAP_MEMORY_MAX_TOKENS = 1500;
export const VOICE_RESTORE_NOTE_MAX_TOKENS = 900;
export const VOICE_REPLAY_MAX_MESSAGES = 24;
export const VOICE_REPLAY_MAX_TOKENS = 8000;

export const ENABLE_LEGACY_HISTORY_SYNC = false;

// Auto-reconnect settings
export const MAX_RECONNECT_ATTEMPTS = 5;
export const RECONNECT_DELAY_MS = 3000;

export const GEMINI_LIVE_MODEL = 'gemini-3.1-flash-live-preview';

// Compression thresholds tuned for a 32k Live context window.
export const GEMINI_COMPRESSION_TRIGGER_TOKENS = '24576';
export const GEMINI_COMPRESSION_TARGET_TOKENS = '16384';

export const GEMINI_LIVE_COST_RATES_USD_PER_MILLION = {
  INPUT_AUDIO: 3.0,
  OUTPUT_AUDIO: 12.0,
  INPUT_TEXT: 0.75,
  OUTPUT_TEXT: 4.5,
} as const;

// Legacy Kimi pricing reference kept for compatibility. Child-agent delegation now uses Gemini.
export const KIMI_K25_COST_RATES_USD_PER_MILLION = {
  INPUT: 0.60,   // $0.60 / 1M prompt tokens
  OUTPUT: 2.50,  // $2.50 / 1M completion tokens
} as const;

export const calculateKimiK25CostUsd = (promptTokens: number, completionTokens: number): number =>
  (promptTokens / 1_000_000) * KIMI_K25_COST_RATES_USD_PER_MILLION.INPUT
  + (completionTokens / 1_000_000) * KIMI_K25_COST_RATES_USD_PER_MILLION.OUTPUT;

type GeminiLiveCostUsage = {
  inputAudioTokens?: number;
  outputAudioTokens?: number;
  inputTextTokens?: number;
  outputTextTokens?: number;
};

export const calculateGeminiLiveCostUsd = (usage: GeminiLiveCostUsage): number => {
  const inputAudio = ((usage.inputAudioTokens || 0) / 1_000_000) * GEMINI_LIVE_COST_RATES_USD_PER_MILLION.INPUT_AUDIO;
  const outputAudio = ((usage.outputAudioTokens || 0) / 1_000_000) * GEMINI_LIVE_COST_RATES_USD_PER_MILLION.OUTPUT_AUDIO;
  const inputText = ((usage.inputTextTokens || 0) / 1_000_000) * GEMINI_LIVE_COST_RATES_USD_PER_MILLION.INPUT_TEXT;
  const outputText = ((usage.outputTextTokens || 0) / 1_000_000) * GEMINI_LIVE_COST_RATES_USD_PER_MILLION.OUTPUT_TEXT;

  return inputAudio + outputAudio + inputText + outputText;
};
