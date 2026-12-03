import {
  ToolContext,
  ToolExecutionProfile,
  ToolExecutionResult,
  ToolSupplementalContent,
} from './types';

export const DIRECT_VOICE_MAX_TOOL_CALLS_PER_TURN = 8;
export const DIRECT_VOICE_MAX_OUTPUT_CHARS = 1000;
export const DIRECT_VOICE_EXEC_TIMEOUT_MS = 10_000;
export const DIRECT_VOICE_CHAIN_LIMIT_MESSAGE = 'Chain limit reached. Summarize current state to the user.';

const LARGE_BINARY_KEYS = new Set([
  'image',
  'base64',
  'inlineData',
  'blob',
  'bytes',
  'buffer',
  'html',
  'dom',
  'outerHTML',
  'innerHTML',
]);

const PREFERRED_METADATA_KEYS = new Set([
  'title',
  'url',
  'elementCount',
  'charCount',
  'count',
  'tabCount',
  'remainingTabs',
  'status',
  'startedAt',
  'runId',
  'priority',
  'mimeType',
  'visionAttached',
  'fileName',
  'filePath',
  'closedTitle',
  'index',
  'selector',
  'value',
  'state',
  'direction',
  'amount',
]);

type ToolCallCounter = { current: number };

export type ToolExecutionPolicy = {
  profile: ToolExecutionProfile;
  allowRawToolData: boolean;
  maxToolCalls?: number;
  currentToolCallCount?: ToolCallCounter;
  maxToolOutputChars?: number;
  toolCallLimitMessage: string;
};

const clampText = (value: string, maxChars: number) => {
  const normalized = value.replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxChars) return normalized;
  return `${normalized.slice(0, Math.max(0, maxChars - 18))} [truncated]`;
};

const safeJsonLength = (value: unknown) => {
  try {
    return JSON.stringify(value).length;
  } catch {
    return Number.MAX_SAFE_INTEGER;
  }
};

const sanitizePrimitive = (value: unknown, maxChars: number) => {
  if (typeof value === 'string') return clampText(value, maxChars);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (value === null || value === undefined) return value;
  return clampText(String(value), maxChars);
};

const summarizeArray = (items: unknown[], maxChars: number) => {
  const preview = items
    .slice(0, 4)
    .map((item) => summarizeUnknown(item, Math.max(48, Math.floor(maxChars / 4))))
    .filter(Boolean);

  if (items.length > 4) {
    preview.push(`+${items.length - 4} more`);
  }

  return preview.join(', ');
};

const sanitizeObject = (value: Record<string, any>, maxChars: number) => {
  const next: Record<string, any> = {};
  const entries = Object.entries(value);

  for (const [key, entry] of entries) {
    if (LARGE_BINARY_KEYS.has(key)) {
      if (key === 'image' && typeof value.mimeType === 'string') {
        next.mimeType = value.mimeType;
      }
      next[key] = '[omitted]';
      continue;
    }

    if (PREFERRED_METADATA_KEYS.has(key)) {
      next[key] = sanitizePrimitive(entry, Math.min(160, maxChars));
      continue;
    }

    if (Array.isArray(entry)) {
      next[key] = summarizeArray(entry, Math.min(200, maxChars));
      continue;
    }

    if (entry && typeof entry === 'object') {
      const childEntries = Object.entries(entry as Record<string, unknown>).slice(0, 4);
      next[key] = Object.fromEntries(
        childEntries.map(([childKey, childValue]) => [
          childKey,
          sanitizePrimitive(childValue, Math.min(120, Math.floor(maxChars / 2))),
        ])
      );
      continue;
    }

    next[key] = sanitizePrimitive(entry, Math.min(160, maxChars));
  }

  return next;
};

const summarizeUnknown = (value: unknown, maxChars: number): string => {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return clampText(value, maxChars);
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return clampText(summarizeArray(value, maxChars), maxChars);
  if (typeof value === 'object') {
    const sanitized = sanitizeObject(value as Record<string, unknown>, maxChars);
    return clampText(JSON.stringify(sanitized), maxChars);
  }
  return clampText(String(value), maxChars);
};

const summarizeSnapshot = (response: ToolExecutionResult, maxChars: number) => {
  const raw = typeof response.result === 'string' ? response.result : '';
  const lines = raw.split('\n').map((line) => line.trim()).filter(Boolean);
  const titleLine = lines[0]?.replace(/^SNAPSHOT\s+[^A-Za-z0-9]+\s+/, '') || 'page snapshot captured';
  const importantLines = lines
    .slice(1)
    .filter((line) => /^\[\d+\]/.test(line))
    .slice(0, 6);

  const metadata = sanitizeObject((response.data || {}) as Record<string, any>, 180);
  const summary = importantLines.length > 0
    ? `Snapshot captured for ${titleLine}. Key elements: ${importantLines.join('; ')}`
    : `Snapshot captured for ${titleLine}.`;

  return {
    result: clampText(summary, maxChars),
    data: metadata,
  };
};

const summarizeBrowserText = (response: ToolExecutionResult, maxChars: number) => {
  const charCount = typeof response.data?.charCount === 'number'
    ? response.data.charCount
    : undefined;
  const excerptBudget = Math.max(180, maxChars - 120);
  const excerpt = summarizeUnknown(response.result, excerptBudget);
  const prefix = charCount ? `Extracted text (${charCount} chars). ` : 'Extracted text. ';

  return {
    result: clampText(`${prefix}${excerpt}`, maxChars),
    data: charCount ? { charCount } : undefined,
  };
};

const summarizeScriptResult = (response: ToolExecutionResult, maxChars: number) => {
  const summarizedData = response.data && typeof response.data === 'object'
    ? sanitizeObject(response.data as Record<string, any>, Math.max(160, maxChars - 140))
    : undefined;
  const result = summarizedData
    ? `Script executed. Result summary: ${summarizeUnknown(summarizedData, Math.max(180, maxChars - 120))}`
    : summarizeUnknown(response.result, maxChars);

  return {
    result: clampText(result || 'Script executed.', maxChars),
    data: summarizedData,
  };
};

const summarizeTabs = (response: ToolExecutionResult, maxChars: number) => {
  const tabs = Array.isArray(response.data) ? response.data.slice(0, 4) : [];
  const summarizedTabs = tabs.map((tab: any) => ({
    index: tab?.index,
    title: sanitizePrimitive(tab?.title, 60),
    url: sanitizePrimitive(tab?.url, 100),
    isActive: tab?.isActive === true,
  }));
  const result = summarizedTabs.length > 0
    ? `${tabs.length} tabs preview: ${summarizedTabs.map((tab) => `[${tab.index}] ${tab.title}`).join('; ')}`
    : summarizeUnknown(response.result, maxChars);

  return {
    result: clampText(result, maxChars),
    data: summarizedTabs.length > 0 ? { tabs: summarizedTabs, count: Array.isArray(response.data) ? response.data.length : tabs.length } : undefined,
  };
};

const summarizeGenericResult = (toolName: string, response: ToolExecutionResult, maxChars: number) => {
  switch (toolName) {
    case 'browser_snapshot':
      return summarizeSnapshot(response, maxChars);
    case 'browser_extract_text':
      return summarizeBrowserText(response, maxChars);
    case 'browser_execute_script':
      return summarizeScriptResult(response, maxChars);
    case 'browser_get_tabs':
      return summarizeTabs(response, maxChars);
    default:
      return {
        result: response.result !== undefined ? clampText(summarizeUnknown(response.result, maxChars), maxChars) : undefined,
        data: response.data && typeof response.data === 'object'
          ? sanitizeObject(response.data as Record<string, any>, Math.max(140, maxChars - 180))
          : response.data !== undefined
            ? sanitizePrimitive(response.data, Math.max(120, maxChars - 180))
            : undefined,
      };
  }
};

const buildVisionSupplementalContent = (
  toolName: string,
  screenshot: { data: string; mimeType: string }
): ToolSupplementalContent => ({
  usageType: 'non_billable_system',
  payload: {
    turns: [{
      role: 'user',
      parts: [
        {
          text: `[TOOL_VISION] ${toolName} captured a screenshot. Use this image as the visual result for the tool you just ran.`,
        },
        {
          inlineData: {
            mimeType: screenshot.mimeType,
            data: screenshot.data,
          },
        },
      ],
    }],
    turnComplete: false,
  },
});

const enforceResponseBudget = (response: ToolExecutionResult, maxChars: number) => {
  const nextResponse: ToolExecutionResult = { ...response };

  if (safeJsonLength(nextResponse) <= maxChars) {
    return nextResponse;
  }

  delete nextResponse.debugInfo;
  if (safeJsonLength(nextResponse) <= maxChars) {
    return nextResponse;
  }

  if (nextResponse.data !== undefined) {
    if (typeof nextResponse.data === 'object') {
      nextResponse.data = sanitizeObject(nextResponse.data as Record<string, any>, 120);
    } else {
      nextResponse.data = sanitizePrimitive(nextResponse.data, 120);
    }
  }
  if (safeJsonLength(nextResponse) <= maxChars) {
    return nextResponse;
  }

  if (typeof nextResponse.result === 'string') {
    nextResponse.result = clampText(nextResponse.result, Math.max(160, maxChars - 220));
  }
  if (typeof nextResponse.error === 'string') {
    nextResponse.error = clampText(nextResponse.error, Math.max(160, maxChars - 220));
  }
  if (safeJsonLength(nextResponse) <= maxChars) {
    return nextResponse;
  }

  delete nextResponse.data;
  if (safeJsonLength(nextResponse) <= maxChars) {
    return nextResponse;
  }

  if (typeof nextResponse.result === 'string') {
    nextResponse.result = clampText(nextResponse.result, Math.max(120, maxChars - 180));
  }
  if (typeof nextResponse.error === 'string') {
    nextResponse.error = clampText(nextResponse.error, Math.max(120, maxChars - 180));
  }

  return nextResponse;
};

export const resolveToolExecutionPolicy = (context: ToolContext): ToolExecutionPolicy => {
  const profile = context.executionProfile
    || (context.voiceAssistantMode === 'unified'
      ? 'voice_unified'
      : 'chat_full');

  const isVoiceProfile = profile === 'voice_unified' || profile === 'voice_direct';

  const currentToolCallCount = context.currentToolCallCount || context.currentToolCallsInTurn;
  const maxToolCalls = context.maxToolCalls
    ?? context.maxToolCallsPerTurn
    ?? (isVoiceProfile ? DIRECT_VOICE_MAX_TOOL_CALLS_PER_TURN : undefined);

  return {
    profile,
    allowRawToolData: context.allowRawToolData ?? !isVoiceProfile,
    maxToolCalls,
    currentToolCallCount,
    maxToolOutputChars: context.maxToolOutputChars
      ?? (isVoiceProfile ? DIRECT_VOICE_MAX_OUTPUT_CHARS : undefined),
    toolCallLimitMessage: context.toolCallLimitMessage || DIRECT_VOICE_CHAIN_LIMIT_MESSAGE,
  };
};

export const createToolChainLimitResponse = (
  toolName: string,
  policy: ToolExecutionPolicy
): ToolExecutionResult => ({
  success: false,
  toolName,
  error: policy.toolCallLimitMessage,
  errorCode: 'PERMISSION_DENIED',
  errorCategory: 'permanent',
  retryable: false,
  _middleware: {
    stopBatch: true,
    supplementalContent: !policy.allowRawToolData
      ? [{
          usageType: 'non_billable_system',
          payload: {
            turns: [{
              role: 'user',
              parts: [{ text: policy.toolCallLimitMessage }],
            }],
            turnComplete: false,
          },
        }]
      : undefined,
  },
});

export const applyToolExecutionMiddleware = (
  toolName: string,
  response: ToolExecutionResult,
  policy: ToolExecutionPolicy
): ToolExecutionResult => {
  if (policy.allowRawToolData) {
    return response;
  }

  const maxChars = policy.maxToolOutputChars || DIRECT_VOICE_MAX_OUTPUT_CHARS;
  const nextResponse: ToolExecutionResult = {
    success: response.success,
    toolName: response.toolName || toolName,
    errorCode: response.errorCode,
    errorCategory: response.errorCategory,
    retryable: response.retryable,
    retrySuggestion: response.retrySuggestion ? clampText(response.retrySuggestion, 180) : undefined,
    debugInfo: response.debugInfo ? sanitizeObject(response.debugInfo, 140) : undefined,
  };

  if (typeof response.error === 'string') {
    nextResponse.error = clampText(response.error, Math.max(180, maxChars - 220));
  }

  const summarized = summarizeGenericResult(toolName, response, Math.max(180, maxChars - 220));
  if (summarized.result !== undefined) {
    nextResponse.result = summarized.result;
  }
  if (summarized.data !== undefined) {
    nextResponse.data = summarized.data;
  }

  if (response._screenshotForVision) {
    nextResponse.result = 'Screenshot captured and attached for visual analysis.';
    nextResponse.data = {
      ...(typeof nextResponse.data === 'object' && nextResponse.data !== null ? nextResponse.data as Record<string, any> : {}),
      visionAttached: true,
      mimeType: response._screenshotForVision.mimeType,
    };
    nextResponse._middleware = {
      supplementalContent: [buildVisionSupplementalContent(toolName, response._screenshotForVision)],
    };
  }

  if (response._middleware?.supplementalContent?.length) {
    nextResponse._middleware = {
      ...(nextResponse._middleware || {}),
      supplementalContent: [
        ...(nextResponse._middleware?.supplementalContent || []),
        ...response._middleware.supplementalContent,
      ],
    };
  }

  if (response._middleware?.stopBatch) {
    nextResponse._middleware = {
      ...(nextResponse._middleware || {}),
      stopBatch: true,
    };
  }

  return enforceResponseBudget(nextResponse, maxChars);
};

export const stripInternalToolFields = (response: ToolExecutionResult): ToolExecutionResult => {
  const { _middleware, _screenshotForVision, _devAlert, ...rest } = response;
  return rest;
};

export const truncateToolExecutionResult = (
  response: ToolExecutionResult,
  maxChars: number
): ToolExecutionResult => {
  const nextResponse: ToolExecutionResult = { ...response };

  if (typeof nextResponse.result === 'string') {
    nextResponse.result = clampText(nextResponse.result, maxChars);
  }

  if (typeof nextResponse.error === 'string') {
    nextResponse.error = clampText(nextResponse.error, maxChars);
  }

  if (typeof nextResponse.details === 'string') {
    nextResponse.details = clampText(nextResponse.details, maxChars);
  }

  if (typeof nextResponse.data === 'string') {
    nextResponse.data = clampText(nextResponse.data, maxChars);
  }

  return nextResponse;
};
