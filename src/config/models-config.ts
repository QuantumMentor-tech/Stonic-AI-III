export interface ModelMetadata {
  id: string;
  name: string;
  provider: 'google' | 'moonshot';
  contextWindow: number;
  description: string;
}

export const MAIN_ASSISTANT_MODEL_ID = 'gemini-3.1-flash-live-preview';
export const MAIN_ASSISTANT_MODEL_NAME = 'Gemini 3.1 Flash Live Preview';

export const CHILD_AGENT_MODEL_ID = 'gemini-3-flash-preview';
export const CHILD_AGENT_MODEL_NAME = 'Gemini 3 Flash Preview';

export const MAIN_ASSISTANT_MODEL: ModelMetadata = {
  id: MAIN_ASSISTANT_MODEL_ID,
  name: MAIN_ASSISTANT_MODEL_NAME,
  provider: 'google',
  contextWindow: 32768,
  description: 'Unified live multimodal assistant for voice, typed chat, files, and visual context.',
};

export const CHILD_AGENT_MODEL: ModelMetadata = {
  id: CHILD_AGENT_MODEL_ID,
  name: CHILD_AGENT_MODEL_NAME,
  provider: 'google',
  contextWindow: 256000,
  description: 'Dedicated Gemini worker model for background child-agent tasks.',
};

export const MODEL_SLOTS = {
  mainAssistant: [MAIN_ASSISTANT_MODEL],
  childAgent: [CHILD_AGENT_MODEL],
} as const;

const MODEL_BY_ID: Record<string, ModelMetadata> = {
  [MAIN_ASSISTANT_MODEL.id]: MAIN_ASSISTANT_MODEL,
  [CHILD_AGENT_MODEL.id]: CHILD_AGENT_MODEL,
};

export const getModelById = (id?: string | null) => {
  if (!id) return undefined;
  return MODEL_BY_ID[id];
};
