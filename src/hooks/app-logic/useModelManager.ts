import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CHILD_AGENT_MODEL,
  CHILD_AGENT_MODEL_ID,
  CURATED_CHILD_MODELS,
  CURATED_MAIN_MODELS,
  MAIN_ASSISTANT_MODEL,
  MAIN_ASSISTANT_MODEL_ID,
  ModelMetadata,
} from '../../config/models-config';
import {
  fetchAvailableGeminiModels,
  validateOrMigrateModelSelection,
} from '../../lib/gemini-models-service';

const LEGACY_MAIN_ASSISTANT_STORAGE_KEY = 'stonic_main_assistant_model';
const LEGACY_CHILD_AGENT_STORAGE_KEY = 'stonic_child_agent_model';
export const MAIN_ASSISTANT_STORAGE_KEY = 'cortexa_main_assistant_model';
export const CHILD_AGENT_STORAGE_KEY = 'cortexa_child_agent_model';

const readStorageWithLegacyFallback = (newKey: string, legacyKey: string) => {
  const current = localStorage.getItem(newKey);
  if (current !== null) return current;
  const legacy = localStorage.getItem(legacyKey);
  if (legacy !== null) {
    localStorage.setItem(newKey, legacy);
  }
  return legacy;
};

export const useModelManager = () => {
  const [mainModels, setMainModels] = useState<ModelMetadata[]>(CURATED_MAIN_MODELS);
  const [childModels, setChildModels] = useState<ModelMetadata[]>(CURATED_CHILD_MODELS);
  const [isRefreshingModels, setIsRefreshingModels] = useState(false);
  const [modelsNotice, setModelsNotice] = useState<string | null>(null);
  const [modelsFromApi, setModelsFromApi] = useState(false);

  const [mainAssistantModel, setMainAssistantModel] = useState(() => {
    const saved = readStorageWithLegacyFallback(MAIN_ASSISTANT_STORAGE_KEY, LEGACY_MAIN_ASSISTANT_STORAGE_KEY);
    return saved?.trim() || MAIN_ASSISTANT_MODEL_ID;
  });

  const [childAgentModel, setChildAgentModel] = useState(() => {
    const saved = readStorageWithLegacyFallback(CHILD_AGENT_STORAGE_KEY, LEGACY_CHILD_AGENT_STORAGE_KEY);
    return saved?.trim() || CHILD_AGENT_MODEL_ID;
  });

  useEffect(() => {
    localStorage.setItem(MAIN_ASSISTANT_STORAGE_KEY, mainAssistantModel);
  }, [mainAssistantModel]);

  useEffect(() => {
    localStorage.setItem(CHILD_AGENT_STORAGE_KEY, childAgentModel);
  }, [childAgentModel]);

  const refreshModels = useCallback(async (explicitApiKey?: string) => {
    setIsRefreshingModels(true);
    try {
      const electronAPI = (window as any).electronAPI;
      const key = explicitApiKey?.trim() || (await electronAPI?.invoke?.('get-gemini-token')) || '';
      const result = await fetchAvailableGeminiModels(key);
      setMainModels(result.mainAssistant);
      setChildModels(result.childAgent);
      setModelsFromApi(result.fromApi);

      const notices: string[] = [];
      if (result.error) {
        notices.push(result.error);
      }

      if (result.fromApi) {
        const storedMain = localStorage.getItem(MAIN_ASSISTANT_STORAGE_KEY);
        const mainCheck = validateOrMigrateModelSelection(storedMain, result.mainAssistant, MAIN_ASSISTANT_MODEL_ID);
        if (mainCheck.migratedFrom) {
          setMainAssistantModel(mainCheck.modelId);
          if (mainCheck.reason) notices.push(`Main Assistant: ${mainCheck.reason}`);
        }

        const storedChild = localStorage.getItem(CHILD_AGENT_STORAGE_KEY);
        const childCheck = validateOrMigrateModelSelection(storedChild, result.childAgent, CHILD_AGENT_MODEL_ID);
        if (childCheck.migratedFrom) {
          setChildAgentModel(childCheck.modelId);
          if (childCheck.reason) notices.push(`Child Agent: ${childCheck.reason}`);
        }
      }

      setModelsNotice(notices.length > 0 ? notices.join(' ') : null);
      return result;
    } finally {
      setIsRefreshingModels(false);
    }
  }, []);

  useEffect(() => {
    void refreshModels();
  }, [refreshModels]);

  const mainAssistantModelMeta = useMemo(
    () => mainModels.find((model) => model.id === mainAssistantModel) || MAIN_ASSISTANT_MODEL,
    [mainModels, mainAssistantModel]
  );

  const childAgentModelMeta = useMemo(
    () => childModels.find((model) => model.id === childAgentModel) || CHILD_AGENT_MODEL,
    [childModels, childAgentModel]
  );

  return {
    mainAssistantModel,
    setMainAssistantModel,
    childAgentModel,
    setChildAgentModel,
    mainAssistantModelMeta,
    childAgentModelMeta,
    mainModels,
    childModels,
    isRefreshingModels,
    modelsNotice,
    modelsFromApi,
    refreshModels,
  };
};
