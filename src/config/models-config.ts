export interface ModelMetadata {
  id: string;
  name: string;
  provider: 'google' | 'moonshot';
  contextWindow: number;
  description: string;
  recommended?: boolean;
}

export const MAIN_ASSISTANT_MODEL_ID = 'gemini-3.8-live';
export const MAIN_ASSISTANT_MODEL_NAME = 'Gemini 3.8 Live (gemini-3.8-live)';

export const CHILD_AGENT_MODEL_ID = 'gemini-3.5-flash';
export const CHILD_AGENT_MODEL_NAME = 'Gemini 3.5 Flash (gemini-3.5-flash)';

export const MAIN_ASSISTANT_MODEL: ModelMetadata = {
  id: MAIN_ASSISTANT_MODEL_ID,
  name: MAIN_ASSISTANT_MODEL_NAME,
  provider: 'google',
  contextWindow: 131072,
  description: 'Recommended GA live multimodal assistant for voice, typed chat, files, and visual context.',
  recommended: true,
};

export const CURATED_MAIN_MODELS: ModelMetadata[] = [
  MAIN_ASSISTANT_MODEL,
  {
    id: 'gemini-4-live',
    name: 'Gemini 4 Live (gemini-4-live)',
    provider: 'google',
    contextWindow: 131072,
    description: 'Latest generation live multimodal assistant.',
  },
  {
    id: 'gemini-3.1-flash-live-preview',
    name: 'Gemini 3.1 Flash Live Preview (gemini-3.1-flash-live-preview)',
    provider: 'google',
    contextWindow: 131072,
    description: 'Legacy preview live model (superseded by gemini-3.8-live).',
  },
];

export const CHILD_AGENT_MODEL: ModelMetadata = {
  id: CHILD_AGENT_MODEL_ID,
  name: CHILD_AGENT_MODEL_NAME,
  provider: 'google',
  contextWindow: 1048576,
  description: 'Recommended fast Gemini Flash model for background child-agent tasks and text fallback.',
  recommended: true,
};

export const CURATED_CHILD_MODELS: ModelMetadata[] = [
  CHILD_AGENT_MODEL,
  {
    id: 'gemini-3.8-flash',
    name: 'Gemini 3.8 Flash (gemini-3.8-flash)',
    provider: 'google',
    contextWindow: 1048576,
    description: 'Latest Gemini 3.8 Flash model for agentic tasks.',
  },
  {
    id: 'gemini-2.5-flash',
    name: 'Gemini 2.5 Flash (gemini-2.5-flash)',
    provider: 'google',
    contextWindow: 1048576,
    description: 'Stable fast Flash model.',
  },
];

export const MODEL_SLOTS = {
  mainAssistant: CURATED_MAIN_MODELS,
  childAgent: CURATED_CHILD_MODELS,
} as const;

const MODEL_BY_ID: Record<string, ModelMetadata> = Object.fromEntries(
  [...CURATED_MAIN_MODELS, ...CURATED_CHILD_MODELS].map((m) => [m.id, m])
);

export const getModelById = (id?: string | null) => {
  if (!id) return undefined;
  return MODEL_BY_ID[id];
};
