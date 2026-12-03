import { ToolDefinition } from './types';
import { runtimeTools } from './runtime-tools';
import { fsTools } from './fs-tools';
import {
  legacyOrchestrationAliasTools,
  orchestrationTools,
  sessionTools,
  dashboardTools,
  notesTasksTools,
  communicationTools,
} from './orchestration-tools';
import { browserTools } from './browser-tools';
import { webSearchTools } from './web-search-tools';
import { visualTools } from './visual-tools';
import { systemTools } from './system-tools';

export * from './types';

export {
  runtimeTools,
  fsTools,
  orchestrationTools,
  sessionTools,
  dashboardTools,
  notesTasksTools,
  communicationTools,
  legacyOrchestrationAliasTools,
  browserTools,
  webSearchTools,
  visualTools,
  systemTools,
};

export const ALL_AI_TOOLS: ToolDefinition[] = [
  ...runtimeTools,
  ...fsTools,
  ...orchestrationTools,
  ...sessionTools,
  ...dashboardTools,
  ...notesTasksTools,
  ...communicationTools,
  ...systemTools,
  ...legacyOrchestrationAliasTools,
  ...browserTools,
  ...webSearchTools,
  ...visualTools,
];

const WORKER_EXCLUDED_TOOL_NAMES = new Set([
  'delegate_task',
  'stop_chatbot',
  'parent_delegate_task',
  'parent_list_tasks',
  'parent_inspect_task',
  'parent_stop_task',
  'parent_restart_task',
]);

export const CHATBOT_AI_TOOLS: ToolDefinition[] = ALL_AI_TOOLS.filter(
  (tool) => !WORKER_EXCLUDED_TOOL_NAMES.has(tool.name)
);

export const SHARED_WORKER_AI_TOOLS = CHATBOT_AI_TOOLS;

// Legacy exports kept for backward compatibility
export const VOICE_ORCHESTRATOR_TOOLS: ToolDefinition[] = ALL_AI_TOOLS.filter(
  (tool) => !new Set(['delegate_task', 'stop_chatbot', 'query_recent_chat']).has(tool.name)
);
export const VOICE_DIRECT_TOOLS: ToolDefinition[] = SHARED_WORKER_AI_TOOLS;

// Unified voice tools: all capabilities (direct + delegation) minus legacy aliases
const VOICE_UNIFIED_EXCLUDED = new Set(['delegate_task', 'stop_chatbot', 'query_recent_chat']);
export const VOICE_UNIFIED_TOOLS: ToolDefinition[] = ALL_AI_TOOLS.filter(
  (tool) => !VOICE_UNIFIED_EXCLUDED.has(tool.name)
);

export const getVoiceUnifiedGeminiTools = () => {
  return convertToGeminiFormat(VOICE_UNIFIED_TOOLS);
};

/** @deprecated Use getVoiceUnifiedGeminiTools */
export const getVoiceOrchestratorGeminiTools = getVoiceUnifiedGeminiTools;
/** @deprecated Use getVoiceUnifiedGeminiTools */
export const getVoiceDirectGeminiTools = getVoiceUnifiedGeminiTools;

export const getSharedWorkerGeminiTools = () => {
  return convertToGeminiFormat(SHARED_WORKER_AI_TOOLS);
};

export const TOOL_CATEGORIES = {
  runtime: runtimeTools,
  fs: fsTools,
  orchestration: orchestrationTools,
  notesTasks: notesTasksTools,
  communication: communicationTools,
  system: systemTools,
  orchestrationLegacyAliases: legacyOrchestrationAliasTools,
  browser: browserTools,
  webSearch: webSearchTools,
  visual: visualTools,
};

const convertSchema = (schema: any): any => {
  if (!schema || typeof schema !== 'object') return schema;

  const nextSchema = { ...schema };
  if (typeof nextSchema.type === 'string') {
    nextSchema.type = nextSchema.type.toLowerCase();
  }

  if (nextSchema.properties) {
    const nextProps: Record<string, any> = {};
    for (const [key, value] of Object.entries(nextSchema.properties)) {
      nextProps[key] = convertSchema(value);
    }
    nextSchema.properties = nextProps;
  }

  if (nextSchema.items) {
    nextSchema.items = convertSchema(nextSchema.items);
  }

  return nextSchema;
};

export const convertToGeminiFormat = (tools: ToolDefinition[]) => {
  return [{
    functionDeclarations: tools.map((tool) => ({
      name: tool.name,
      description: tool.description,
      parameters: convertSchema(tool.parameters),
    })),
  }];
};

export const getGeminiTools = () => {
  return [...convertToGeminiFormat(CHATBOT_AI_TOOLS)];
};

const convertToOpenAIResponsesSchema = (schema: any): any => {
  if (!schema || typeof schema !== 'object') return schema;

  const normalized: any = Array.isArray(schema) ? [] : {};
  for (const [key, value] of Object.entries(schema)) {
    if (key === 'type' && typeof value === 'string') {
      normalized[key] = value.toLowerCase();
      continue;
    }
    normalized[key] = convertToOpenAIResponsesSchema(value);
  }

  return normalized;
};

export const getOpenAIResponsesTools = (scope: 'chatbot' | 'all' = 'chatbot') => {
  const sourceTools = scope === 'all' ? ALL_AI_TOOLS : CHATBOT_AI_TOOLS;
  return sourceTools.map((tool) => ({
    type: 'function',
    name: tool.name,
    description: tool.description,
    parameters: convertToOpenAIResponsesSchema(tool.parameters),
  }));
};

/** @deprecated Use CHATBOT_AI_TOOLS */
export const getActiveTools = () => getGeminiTools();

/** @deprecated Use ALL_AI_TOOLS */
export const VOICE_ALL_TOOLS: ToolDefinition[] = ALL_AI_TOOLS;
