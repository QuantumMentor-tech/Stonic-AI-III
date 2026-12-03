/**
 * ═══════════════════════════════════════════════════
 *  AI TOOLS TYPE DEFINITIONS (Production Grade)
 * ═══════════════════════════════════════════════════
 */

import { Message } from '../types';

export interface ToolDefinition {
  name: string;
  description: string;
  parameters: {
    type: string;
    properties?: Record<string, any>;
    required?: string[];
    items?: any;
  };
}

export type ToolExecutionProfile =
  | 'voice_unified'
  | 'voice_direct'
  | 'voice_parent'
  | 'agentic_worker'
  | 'chat_full';

export type SupplementalToolUsageType = 'billable_user' | 'non_billable_system';

export interface ToolSupplementalContent {
  payload: any;
  usageType?: SupplementalToolUsageType;
}

export interface ToolMiddlewareDirective {
  stopBatch?: boolean;
  supplementalContent?: ToolSupplementalContent[];
}

export interface ToolContext {
  addLog: (type: any, message: string, details?: any) => void;
  onVisualizingChanged?: (isVisualizing: boolean) => void;
  onImageGenerated?: (imageData: string) => void;
  onDiagramGenerated?: (diagram: string) => void;
  onMemoriesUpdated?: (data?: any) => void;
  onDashboardUpdated?: (data: any) => void;
  onNotesUpdated?: (data?: any) => void;
  onTasksUpdated?: (data?: any) => void;
  onYouTubePlay?: (videoId: string) => void;
  selectedModel?: string;
  sendOpenRouterChat?: (text: string, modelId: string, attachments?: any[]) => Promise<any>;
  stopOpenRouterChat?: (runId?: string) => void;
  onSkillLoaded?: () => void;
  electronAPI: any;
  apiKey?: string;
  runId?: string;
  signal?: AbortSignal;
  isCancelled?: () => boolean;
  executionProfile?: ToolExecutionProfile;
  voiceAssistantMode?: 'unified' | 'agentic' | 'direct';
  currentToolCallCount?: { current: number };
  maxToolCalls?: number;
  toolCallLimitMessage?: string;
  allowRawToolData?: boolean;
  supplementalContentEmitter?: (content: ToolSupplementalContent) => Promise<void> | void;
  currentToolCallsInTurn?: { current: number };
  maxToolCallsPerTurn?: number;
  currentDelegationsInTurn?: { current: number };
  maxDelegationsPerTurn?: number;
  maxToolOutputChars?: number;
  runtimeTimeoutMs?: number;
  getAttachedFiles?: () => any[];
  getRecentMessages?: () => Message[];
  cleanup?: () => void;
}

// ═══════════════════════════════════════════════════
//  STRUCTURED TOOL RESPONSE SYSTEM
// ═══════════════════════════════════════════════════

/**
 * Error classification codes for tools.
 * AI uses these to decide: retry, change approach, or report.
 */
export type ToolErrorCode =
  | 'ELEMENT_NOT_FOUND'      // CSS selector or ref not found on page
  | 'SELECTOR_INVALID'       // Malformed selector syntax
  | 'NAVIGATION_TIMEOUT'     // Page failed to load in time
  | 'PAGE_CRASHED'           // Browser page crashed or unresponsive
  | 'BROWSER_NOT_RUNNING'    // Browser context doesn't exist
  | 'FILE_NOT_FOUND'         // Local file path doesn't exist
  | 'PERMISSION_DENIED'      // OS or browser denied the action
  | 'MODULE_NOT_AVAILABLE'   // Required native module (RobotJS, etc.) missing
  | 'IPC_TIMEOUT'            // IPC call between renderer & main timed out
  | 'INVALID_ARGS'           // Tool was called with bad arguments
  | 'NETWORK_ERROR'          // Internet connection or DNS issue
  | 'UNKNOWN_ERROR';         // Unclassified error

/**
 * Error categories help AI decide retry strategy:
 * - transient: retry same action (network blip, timing issue)
 * - permanent: never retry (file doesn't exist, invalid args)
 * - config: system misconfiguration (module not installed)
 * - timeout: action took too long (increase timeout or simplify)
 * - not_found: element/resource not found (take snapshot, try different selector)
 */
export type ToolErrorCategory = 'transient' | 'permanent' | 'config' | 'timeout' | 'not_found';

/**
 * Production-grade tool execution result.
 * Every tool executor MUST return this shape.
 */
export interface ToolExecutionResult {
  // ─── Core Status ───────────────────────────────
  success?: boolean;
  toolName?: string;

  // ─── Success Data ──────────────────────────────
  result?: any;           // Human-readable summary (string)
  data?: any;             // Structured data (object, array, etc.)

  // ─── Error Data ────────────────────────────────
  error?: string;                    // Error message
  errorCode?: ToolErrorCode;         // Classified error type
  errorCategory?: ToolErrorCategory; // Category for retry decisions

  // ─── Retry Intelligence ────────────────────────
  retryable?: boolean;
  retrySuggestion?: string;          // Actionable hint for AI

  // ─── Debug & Diagnostics ───────────────────────
  debugInfo?: {
    ipcChannel?: string;
    executionTimeMs?: number;
    selector?: string;
    attempt?: number;
    [key: string]: any;
  };

  // ─── Developer Alerts ──────────────────────────
  _devAlert?: {
    severity: 'warning' | 'critical';
    message: string;
    toolName: string;
    timestamp: number;
  };

  // ─── Vision Pipeline ──────────────────────────
  _screenshotForVision?: {
    data: string;
    mimeType: string;
  };
  _middleware?: ToolMiddlewareDirective;

  // ─── Legacy Support (backward compat) ──────────
  details?: any;
  diagnostics?: any;
  method?: string;
  videoId?: string;
  status?: string;
  player?: string;
  query?: string;
  action_required?: string;
  important?: string;
  warning?: string;
  [key: string]: any;
}

export interface ToolExecutionContext extends ToolContext {
  // All properties from ToolContext are inherited
}

export interface SkillExecutor {
  execute: (toolName: string, args: any, context: ToolExecutionContext) => Promise<ToolExecutionResult>;
}
