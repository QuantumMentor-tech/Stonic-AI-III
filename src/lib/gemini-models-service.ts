import {
  CHILD_AGENT_MODEL_ID,
  MAIN_ASSISTANT_MODEL_ID,
  MODEL_SLOTS,
  ModelMetadata,
} from '../config/models-config';
import { redactSensitiveKeys } from './live-error-classifier';

export interface LiveModelsFetchResult {
  mainAssistant: ModelMetadata[];
  childAgent: ModelMetadata[];
  fetchedAt: number;
  fromApi: boolean;
  error?: string;
}

const EXCLUDED_LIVE_PATTERNS = /-(translate|transcribe)|robotics/i;
const EXCLUDED_TEXT_PATTERNS = /(tts|image|embedding|aqa|robotics|transcribe|translate|veo|imagen|lyria)/i;

const RECOMMENDED_LIVE_IDS = ['gemini-3.8-live', 'gemini-4-live', 'gemini-3.1-flash-live-preview'];
const RECOMMENDED_TEXT_IDS = ['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash', 'gemini-3.5-flash', 'gemini-2.5-flash'];

function formatModelLabel(id: string, displayName?: string, recommended?: boolean): string {
  const base = displayName && displayName.trim() ? `${displayName.trim()} (${id})` : id;
  return recommended ? `${base}` : base;
}

export async function fetchAvailableGeminiModels(apiKey: string): Promise<LiveModelsFetchResult> {
  if (!apiKey || !apiKey.trim()) {
    return {
      mainAssistant: [...MODEL_SLOTS.mainAssistant],
      childAgent: [...MODEL_SLOTS.childAgent],
      fetchedAt: Date.now(),
      fromApi: false,
      error: 'No Gemini API key configured; using offline curated model list.',
    };
  }

  try {
    const rawModels: any[] = [];
    let pageToken = '';
    do {
      const url = new URL('https://generativelanguage.googleapis.com/v1beta/models');
      url.searchParams.set('pageSize', '100');
      if (pageToken) url.searchParams.set('pageToken', pageToken);

      const response = await fetch(url.toString(), {
        headers: { 'x-goog-api-key': apiKey.trim() },
      });
      const data = await response.json();
      if (!response.ok) {
        const msg = redactSensitiveKeys(data?.error?.message || `HTTP ${response.status}`);
        throw new Error(msg);
      }
      if (Array.isArray(data.models)) {
        rawModels.push(...data.models);
      }
      pageToken = data.nextPageToken || '';
    } while (pageToken);

    const liveList: ModelMetadata[] = [];
    const textList: ModelMetadata[] = [];

    for (const m of rawModels) {
      const id = String(m?.name || '').replace(/^models\//, '').trim();
      if (!id) continue;
      const methods: string[] = Array.isArray(m?.supportedGenerationMethods) ? m.supportedGenerationMethods : [];
      const ctx = Number(m?.inputTokenLimit || 128000);
      const desc = String(m?.description || '').trim();
      const displayName = String(m?.displayName || '').trim();

      if (methods.includes('bidiGenerateContent') && !EXCLUDED_LIVE_PATTERNS.test(id)) {
        const isRecommended = id === RECOMMENDED_LIVE_IDS[0] || id === 'gemini-4-live';
        liveList.push({
          id,
          name: formatModelLabel(id, displayName, isRecommended),
          provider: 'google',
          contextWindow: ctx,
          description: desc || 'Live bidirectional audio/video/text model.',
          recommended: id === RECOMMENDED_LIVE_IDS[0],
        });
      }

      if (methods.includes('generateContent') && !EXCLUDED_TEXT_PATTERNS.test(id) && !methods.includes('bidiGenerateContent')) {
        const isRecommended = id === 'gemini-3.5-flash' || id === 'gemini-3.8-flash';
        textList.push({
          id,
          name: formatModelLabel(id, displayName, isRecommended),
          provider: 'google',
          contextWindow: ctx,
          description: desc || 'Gemini text/tool generation model.',
          recommended: id === 'gemini-3.5-flash' || id === 'gemini-3.8-flash',
        });
      }
    }

    // Sort recommended models to top
    liveList.sort((a, b) => {
      const ia = RECOMMENDED_LIVE_IDS.indexOf(a.id);
      const ib = RECOMMENDED_LIVE_IDS.indexOf(b.id);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.id.localeCompare(b.id);
    });

    textList.sort((a, b) => {
      const ia = RECOMMENDED_TEXT_IDS.indexOf(a.id);
      const ib = RECOMMENDED_TEXT_IDS.indexOf(b.id);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.id.localeCompare(b.id);
    });

    return {
      mainAssistant: liveList.length > 0 ? liveList : [...MODEL_SLOTS.mainAssistant],
      childAgent: textList.length > 0 ? textList : [...MODEL_SLOTS.childAgent],
      fetchedAt: Date.now(),
      fromApi: true,
    };
  } catch (err: any) {
    return {
      mainAssistant: [...MODEL_SLOTS.mainAssistant],
      childAgent: [...MODEL_SLOTS.childAgent],
      fetchedAt: Date.now(),
      fromApi: false,
      error: redactSensitiveKeys(err?.message || 'Failed to fetch Gemini models'),
    };
  }
}

export function validateOrMigrateModelSelection(
  storedId: string | null | undefined,
  available: ModelMetadata[],
  fallbackId: string
): { modelId: string; migratedFrom?: string; reason?: string } {
  const trimmed = String(storedId || '').trim();
  if (!trimmed) {
    const preferred = available.find((m) => m.recommended)?.id || available[0]?.id || fallbackId;
    return { modelId: preferred };
  }

  if (available.some((m) => m.id === trimmed)) {
    return { modelId: trimmed };
  }

  const replacement = available.find((m) => m.recommended)?.id || available[0]?.id || fallbackId;
  return {
    modelId: replacement,
    migratedFrom: trimmed,
    reason: `Saved model "${trimmed}" is unavailable; switched to recommended "${replacement}".`,
  };
}

export function getDefaultMainModelId(available: ModelMetadata[]): string {
  return available.find((m) => m.recommended)?.id || available[0]?.id || MAIN_ASSISTANT_MODEL_ID;
}

export function getDefaultChildModelId(available: ModelMetadata[]): string {
  return available.find((m) => m.recommended)?.id || available[0]?.id || CHILD_AGENT_MODEL_ID;
}
