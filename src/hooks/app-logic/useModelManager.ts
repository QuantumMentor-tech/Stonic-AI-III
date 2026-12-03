import { useEffect, useMemo, useState } from 'react';
import {
  CHILD_AGENT_MODEL,
  CHILD_AGENT_MODEL_ID,
  MAIN_ASSISTANT_MODEL,
  MAIN_ASSISTANT_MODEL_ID,
  MODEL_SLOTS,
} from '../../config/models-config';

export const MAIN_ASSISTANT_STORAGE_KEY = 'stonic_main_assistant_model';
export const CHILD_AGENT_STORAGE_KEY = 'stonic_child_agent_model';

const normalizeModelSelection = (
  candidate: string | null,
  supportedIds: readonly string[],
  fallbackId: string
) => (candidate && supportedIds.includes(candidate) ? candidate : fallbackId);

export const useModelManager = () => {
  const [mainAssistantModel, setMainAssistantModel] = useState(() =>
    normalizeModelSelection(
      localStorage.getItem(MAIN_ASSISTANT_STORAGE_KEY),
      MODEL_SLOTS.mainAssistant.map((model) => model.id),
      MAIN_ASSISTANT_MODEL_ID
    )
  );

  const [childAgentModel, setChildAgentModel] = useState(() =>
    normalizeModelSelection(
      localStorage.getItem(CHILD_AGENT_STORAGE_KEY),
      MODEL_SLOTS.childAgent.map((model) => model.id),
      CHILD_AGENT_MODEL_ID
    )
  );

  useEffect(() => {
    localStorage.setItem(MAIN_ASSISTANT_STORAGE_KEY, mainAssistantModel);
  }, [mainAssistantModel]);

  useEffect(() => {
    localStorage.setItem(CHILD_AGENT_STORAGE_KEY, childAgentModel);
  }, [childAgentModel]);

  const mainAssistantModelMeta = useMemo(
    () => MODEL_SLOTS.mainAssistant.find((model) => model.id === mainAssistantModel) || MAIN_ASSISTANT_MODEL,
    [mainAssistantModel]
  );

  const childAgentModelMeta = useMemo(
    () => MODEL_SLOTS.childAgent.find((model) => model.id === childAgentModel) || CHILD_AGENT_MODEL,
    [childAgentModel]
  );

  return {
    mainAssistantModel,
    setMainAssistantModel,
    childAgentModel,
    setChildAgentModel,
    mainAssistantModelMeta,
    childAgentModelMeta,
  };
};
