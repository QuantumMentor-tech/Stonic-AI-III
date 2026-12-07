export type LiveErrorCategory =
  | 'invalid_key'
  | 'quota_billing'
  | 'model_not_found'
  | 'unsupported_config'
  | 'network_blocked'
  | 'mic_missing'
  | 'mic_denied'
  | 'unknown';

export interface ClassifiedLiveError {
  category: LiveErrorCategory;
  permanent: boolean;
  userMessage: string;
  actionHint: string;
  rawMessage: string;
  closeCode?: number;
}

export function redactSensitiveKeys(input: unknown): string {
  return String(input ?? '')
    .replace(/AIza[0-9A-Za-z_-]{16,}/g, '[REDACTED_API_KEY]')
    .replace(/(x-goog-api-key|api_key|apiKey|key)=([^&\s"']+)/gi, '$1=[REDACTED]');
}

export function classifyLiveError(err: unknown, closeCode?: number): ClassifiedLiveError {
  const raw = redactSensitiveKeys(
    (err as any)?.message || (err as any)?.reason || (typeof err === 'string' ? err : '')
  ).trim();
  const lower = raw.toLowerCase();
  const name = String((err as any)?.name || '').toLowerCase();

  // Microphone errors
  if (
    name === 'notfounderror' ||
    name === 'devicesnotfounderror' ||
    /requested device not found|no microphone|audioinput.*not found/i.test(lower)
  ) {
    return {
      category: 'mic_missing',
      permanent: false,
      userMessage: 'No microphone detected. Running in text-only mode.',
      actionHint: 'Connect a microphone or select an audio input device, or continue using typed chat.',
      rawMessage: raw,
      closeCode,
    };
  }

  if (
    name === 'notallowederror' ||
    name === 'permissiondeniederror' ||
    /permission denied|notallowederror|microphone.*denied/i.test(lower)
  ) {
    return {
      category: 'mic_denied',
      permanent: false,
      userMessage: 'Microphone permission denied. Running in text-only mode.',
      actionHint: 'Enable Microphone access in Windows Settings > Privacy & security > Microphone, then retry.',
      rawMessage: raw,
      closeCode,
    };
  }

  // Invalid / missing API key (permanent)
  if (
    /api key not valid|api_key_invalid|invalid api key|unauthenticated|unauthorized|401|403|api key required/i.test(lower)
  ) {
    return {
      category: 'invalid_key',
      permanent: true,
      userMessage: 'Invalid or missing Gemini API key.',
      actionHint: 'Open Settings > API Keys and enter a valid Gemini API key.',
      rawMessage: raw,
      closeCode,
    };
  }

  // Quota / billing (permanent)
  if (
    /quota|resource_exhausted|429|billing|insufficient|credit|exceeded your current quota/i.test(lower)
  ) {
    return {
      category: 'quota_billing',
      permanent: true,
      userMessage: 'Gemini API quota or billing limit reached.',
      actionHint: 'Check your Google AI Studio / Cloud billing & quota, or switch to another key in Settings.',
      rawMessage: raw,
      closeCode,
    };
  }

  // Model not found (permanent)
  if (
    /not found|is not supported for bidigeneratecontent|invalid_model|unknown model|404/i.test(lower) ||
    closeCode === 1008
  ) {
    return {
      category: 'model_not_found',
      permanent: true,
      userMessage: 'Selected Live model is unavailable or not supported.',
      actionHint: 'Open Settings > Model Slots, click Refresh models, and choose a supported Live model.',
      rawMessage: raw,
      closeCode,
    };
  }

  // Unsupported config (close 1007 / invalid argument)
  if (
    closeCode === 1007 ||
    /invalid argument|bad request|unsupported|modality|thinking level/i.test(lower)
  ) {
    return {
      category: 'unsupported_config',
      permanent: false,
      userMessage: 'Live model rejected an optional setup setting.',
      actionHint: 'Retrying with compatibility settings, or choose gemini-3.8-live in Settings.',
      rawMessage: raw,
      closeCode,
    };
  }

  // Network / WebSocket blocked (retryable)
  if (
    closeCode === 1006 ||
    /network|enotfound|econnrefused|etimedout|err_internet|failed to fetch|websocket|socket/i.test(lower)
  ) {
    return {
      category: 'network_blocked',
      permanent: false,
      userMessage: 'Network or WebSocket connection to Gemini Live failed.',
      actionHint: 'Check your internet connection, firewall, or proxy, then click Retry.',
      rawMessage: raw,
      closeCode,
    };
  }

  return {
    category: 'unknown',
    permanent: false,
    userMessage: raw || 'Live connection failed unexpectedly.',
    actionHint: 'Check the system log for details or click Retry.',
    rawMessage: raw,
    closeCode,
  };
}

export function getExponentialBackoffMs(attemptNumber: number, baseMs = 1500, maxMs = 12000): number {
  const exp = Math.max(0, attemptNumber - 1);
  return Math.min(baseMs * Math.pow(2, exp), maxMs);
}
