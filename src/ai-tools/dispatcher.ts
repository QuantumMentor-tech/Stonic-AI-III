/**
 * ═══════════════════════════════════════════════════
 *  AI TOOLS DISPATCHER - CENTRAL ROUTING
 * ═══════════════════════════════════════════════════
 * 
 * Routes tool calls to appropriate executors.
 * Tracks tool health and emits developer alerts.
 */

import { ToolContext, ToolExecutionResult } from './types';
import { summarizeToolOutcome, looksLikeToolFailure } from '../lib/agent-utils';
import { ToolTrace } from '../types';
import {
  applyToolExecutionMiddleware,
  createToolChainLimitResponse,
  resolveToolExecutionPolicy,
  stripInternalToolFields,
} from './guardrails';

// Import all executors
import { runtimeExecutor } from './executors/runtime-executor';
import { fsExecutor } from './executors/fs-executor';
import { orchestrationExecutor } from './executors/orchestration-executor';
import { browserAutomationExecutor } from './executors/browser-executor';
import { webSearchExecutor } from './executors/web-search-executor';
import { visualToolsExecutor } from './executors/executor';
import { systemToolsExecutor } from './executors/system-executor';

// ═══════════════════════════════════════════════════
//  TOOL HEALTH TRACKING (Session-level)
// ═══════════════════════════════════════════════════
const toolHealthMap: Record<string, { failures: number; lastError: string; lastFailTime: number }> = {};

const FAILURE_ALERT_THRESHOLD = 3; // Alert after 3 consecutive failures

function trackToolHealth(toolName: string, success: boolean, error?: string) {
  if (!toolHealthMap[toolName]) {
    toolHealthMap[toolName] = { failures: 0, lastError: '', lastFailTime: 0 };
  }

  if (success) {
    // Reset on success
    toolHealthMap[toolName].failures = 0;
  } else {
    toolHealthMap[toolName].failures++;
    toolHealthMap[toolName].lastError = error || 'Unknown';
    toolHealthMap[toolName].lastFailTime = Date.now();
  }

  return toolHealthMap[toolName];
}

export function getToolHealth(): Record<string, { failures: number; lastError: string }> {
  return { ...toolHealthMap };
}

// Tool name to executor mapping
const TOOL_EXECUTOR_MAP: Record<string, any> = {
  // Runtime (2 tools)
  'os_exec': runtimeExecutor,
  'os_process': runtimeExecutor,

  // File System (3 tools)
  'fs_read': fsExecutor,
  'fs_write': fsExecutor,
  'fs_edit': fsExecutor,

  // Orchestration (6 tools)
  'parent_delegate_task': orchestrationExecutor,
  'parent_list_tasks': orchestrationExecutor,
  'parent_inspect_task': orchestrationExecutor,
  'parent_stop_task': orchestrationExecutor,
  'parent_restart_task': orchestrationExecutor,
  'delegate_task': orchestrationExecutor,
  'stop_chatbot': orchestrationExecutor,
  'query_user_profile': orchestrationExecutor,
  'update_user_profile': orchestrationExecutor,
  'store_memory': orchestrationExecutor,
  'query_memory': orchestrationExecutor,
  'query_recent_chat': orchestrationExecutor,
  'ask_user': orchestrationExecutor,
  'load_skill': orchestrationExecutor,
  'end_session': orchestrationExecutor,
  'print_news': orchestrationExecutor,
  'manage_notes': orchestrationExecutor,
  'manage_tasks': orchestrationExecutor,

  // Web Search
  'web_search': webSearchExecutor,

  // Visual Tools
  'generate_diagram': visualToolsExecutor,
  'generate_image': visualToolsExecutor,
  'play_youtube_video': visualToolsExecutor,

  // Communication Tools
  'send_whatsapp': orchestrationExecutor,

  // System Tools
  'take_screenshot': systemToolsExecutor,
  'clipboard_read': systemToolsExecutor,
  'clipboard_write': systemToolsExecutor,
  'send_notification': systemToolsExecutor,

  // Browser Automation — ALL 46 Tools (Complete Chain)
  // 1. Navigation (4)
  'browser_navigate': browserAutomationExecutor,
  'browser_go_back': browserAutomationExecutor,
  'browser_go_forward': browserAutomationExecutor,
  'browser_reload': browserAutomationExecutor,
  // 2. Snapshot & Content (5)
  'browser_snapshot': browserAutomationExecutor,
  'browser_screenshot': browserAutomationExecutor,
  'browser_extract_text': browserAutomationExecutor,
  'browser_get_html': browserAutomationExecutor,
  'browser_query_selector': browserAutomationExecutor,
  // 3. Interactions (8)
  'browser_click': browserAutomationExecutor,
  'browser_type': browserAutomationExecutor,
  'browser_fill_form': browserAutomationExecutor,
  'browser_hover': browserAutomationExecutor,
  'browser_select': browserAutomationExecutor,
  'browser_press_key': browserAutomationExecutor,
  'browser_scroll_into_view': browserAutomationExecutor,
  'browser_highlight': browserAutomationExecutor,
  // 4. Scroll (1)
  'browser_scroll': browserAutomationExecutor,
  // 5. Wait (1)
  'browser_wait': browserAutomationExecutor,
  // 6. JavaScript (1)
  'browser_execute_script': browserAutomationExecutor,
  // 7. File Upload & Drag (2)
  'browser_upload_file': browserAutomationExecutor,
  'browser_drag_drop': browserAutomationExecutor,
  // 8. Downloads (2)
  'browser_wait_download': browserAutomationExecutor,
  'browser_download_by_click': browserAutomationExecutor,
  // 9. Dialog Handling (1)
  'browser_handle_dialog': browserAutomationExecutor,
  // 10. PDF Export (1)
  'browser_save_pdf': browserAutomationExecutor,
  // 11. Cookie Management (3)
  'browser_get_cookies': browserAutomationExecutor,
  'browser_set_cookie': browserAutomationExecutor,
  'browser_clear_cookies': browserAutomationExecutor,
  // 12. Storage Management (3)
  'browser_get_storage': browserAutomationExecutor,
  'browser_set_storage': browserAutomationExecutor,
  'browser_clear_storage': browserAutomationExecutor,
  // 13. Viewport & Device Emulation (7)
  'browser_resize_viewport': browserAutomationExecutor,
  'browser_emulate_device': browserAutomationExecutor,
  'browser_emulate_color_scheme': browserAutomationExecutor,
  'browser_set_offline': browserAutomationExecutor,
  'browser_set_extra_headers': browserAutomationExecutor,
  'browser_set_http_credentials': browserAutomationExecutor,
  'browser_set_geolocation': browserAutomationExecutor,
  // 14. Console & Debugging (2)
  'browser_get_console': browserAutomationExecutor,
  'browser_get_errors': browserAutomationExecutor,
  // 15. Tab Management (4)
  'browser_get_tabs': browserAutomationExecutor,
  'browser_switch_tab': browserAutomationExecutor,
  'browser_new_tab': browserAutomationExecutor,
  'browser_close_tab': browserAutomationExecutor,
  // 16. Close (1)
  'browser_close': browserAutomationExecutor,
};

/**
 * Main dispatch function - routes tool calls to executors
 */
export const dispatchToolCall = async (
  toolName: string,
  args: any,
  context: ToolContext
): Promise<{ response: any; trace: ToolTrace }> => {
  const startedAt = Date.now();
  const executionPolicy = resolveToolExecutionPolicy(context);
  const wasCancelled = () => Boolean(context.signal?.aborted || context.isCancelled?.());
  const createCancelledError = () => {
    const error: any = new Error('DELEGATION_CANCELLED');
    error.code = 'DELEGATION_CANCELLED';
    return error;
  };

  const executeWithCancellation = async <T,>(operation: Promise<T>) => {
    if (!context.signal) return operation;
    if (wasCancelled()) throw createCancelledError();

    return await new Promise<T>((resolve, reject) => {
      const onAbort = () => reject(createCancelledError());
      context.signal!.addEventListener('abort', onAbort, { once: true });

      operation.then(
        (value) => {
          context.signal?.removeEventListener('abort', onAbort);
          resolve(value);
        },
        (error) => {
          context.signal?.removeEventListener('abort', onAbort);
          reject(error);
        }
      );
    });
  };
  try {
    if (wasCancelled()) {
      throw createCancelledError();
    }

    if (
      executionPolicy.currentToolCallCount &&
      typeof executionPolicy.maxToolCalls === 'number'
    ) {
      if (executionPolicy.currentToolCallCount.current >= executionPolicy.maxToolCalls) {
        const limitResponse = createToolChainLimitResponse(toolName, executionPolicy);
        return {
          response: limitResponse,
          trace: {
            name: toolName,
            outcome: limitResponse.error!,
            durationMs: Date.now() - startedAt,
            success: false,
          }
        };
      }

      executionPolicy.currentToolCallCount.current += 1;
    }

    if (
      (context.voiceAssistantMode === 'agentic' || context.voiceAssistantMode === 'unified') &&
      (
        toolName === 'delegate_task' ||
        toolName === 'parent_delegate_task'
      ) &&
      context.currentDelegationsInTurn &&
      typeof context.maxDelegationsPerTurn === 'number'
    ) {
      if (context.currentDelegationsInTurn.current >= context.maxDelegationsPerTurn) {
        const limitResponse: ToolExecutionResult = {
          success: false,
          toolName,
          error: `SYSTEM LIMIT REACHED: parent delegation can be used only ${context.maxDelegationsPerTurn} time per voice turn. A background task is already active, so do not delegate again in this turn.`,
          errorCode: 'PERMISSION_DENIED',
          errorCategory: 'permanent',
          retryable: false,
        };
        return {
          response: limitResponse,
          trace: {
            name: toolName,
            outcome: limitResponse.error!,
            durationMs: Date.now() - startedAt,
            success: false,
          }
        };
      }

      context.currentDelegationsInTurn.current += 1;
    }

    // Find the executor for this tool
    const executor = TOOL_EXECUTOR_MAP[toolName];

    if (!executor) {
      console.warn(`[Dispatcher] No executor found for tool: ${toolName}`);
      const errorResponse: ToolExecutionResult = {
        success: false,
        toolName,
        error: `Tool "${toolName}" is not supported. Available tools: ${Object.keys(TOOL_EXECUTOR_MAP).join(', ')}`,
        errorCode: 'INVALID_ARGS',
        errorCategory: 'permanent',
        retryable: false
      };
      return {
        response: errorResponse,
        trace: {
            name: toolName,
            outcome: errorResponse.error!,
            durationMs: Date.now() - startedAt,
            success: false
        }
      };
    }

    // Execute the tool
    context.addLog?.('tool', `⚡ Executing: ${toolName}`);
    const rawResponse: ToolExecutionResult = await executeWithCancellation(executor.execute(toolName, args, context));
    const response = applyToolExecutionMiddleware(toolName, rawResponse, executionPolicy);
    if (wasCancelled()) {
      throw createCancelledError();
    }
    const durationMs = Date.now() - startedAt;
    const success = !looksLikeToolFailure(response);
    const outcome = summarizeToolOutcome(response);

    // Track tool health
    const health = trackToolHealth(toolName, success, response?.error);

    // Smart logging with context
    if (!success) {
      const logMsg = response?.retryable
        ? `⚠️ Tool issue (retryable): ${toolName} (${(durationMs / 1000).toFixed(1)}s)${response?.retrySuggestion ? ` → ${response.retrySuggestion}` : ''}`
        : `❌ Tool failed: ${toolName} (${(durationMs / 1000).toFixed(1)}s) — ${response?.error || 'Unknown error'}`;

      context.addLog?.('warning', logMsg, {
        errorCode: response?.errorCode,
        errorCategory: response?.errorCategory,
        retryable: response?.retryable,
        debugInfo: response?.debugInfo
      });

      // Developer alert on repeated failures
      if (health.failures >= FAILURE_ALERT_THRESHOLD) {
        context.addLog?.('error', `🚨 DEVELOPER ALERT: Tool "${toolName}" has failed ${health.failures} times in a row. Last error: ${health.lastError}. This tool may be broken and needs investigation.`, {
          _devAlert: {
            severity: 'critical',
            message: `Tool "${toolName}" failing repeatedly (${health.failures}x). Last error: ${health.lastError}`,
            toolName,
            timestamp: Date.now()
          }
        });
      }
    } else {
      context.addLog?.('info', `✅ ${toolName} completed (${(durationMs / 1000).toFixed(1)}s)`);
    }

    return {
        response,
        trace: { name: toolName, outcome, durationMs, success }
    };

  } catch (err: any) {
    if (err?.code === 'DELEGATION_CANCELLED' || err?.message === 'DELEGATION_CANCELLED') {
      throw err;
    }

    console.error(`[Dispatcher] Error executing ${toolName}:`, err);
    const durationMs = Date.now() - startedAt;

    trackToolHealth(toolName, false, err?.message);

    context.addLog?.('error', `💥 Tool crashed: ${toolName} (${(durationMs / 1000).toFixed(1)}s) — ${err?.message || 'Unknown crash'}`, {
      error: err?.message || String(err)
    });

    return {
        response: {
          success: false,
          toolName,
          error: `${toolName} crashed: ${err.message}`,
          errorCode: 'UNKNOWN_ERROR',
          errorCategory: 'transient',
          retryable: true,
          retrySuggestion: 'This was an unexpected crash. Try again — if it keeps happening, the tool may need fixing.'
        },
        trace: {
            name: toolName,
            outcome: err.message || String(err),
            durationMs,
            success: false
        }
    };
  }
};

/**
 * Batch tool execution (for multiple tool calls)
 */
export const handleBatchToolCalls = async (
  toolCalls: any[],
  session: any,
  context: ToolContext
): Promise<ToolTrace[]> => {
  const functionResponses = [];
  const traces: ToolTrace[] = [];

  for (const call of toolCalls) {
    const { response, trace } = await dispatchToolCall(call.name, call.args, context);
    traces.push(trace);
    const supplementalContent = response?._middleware?.supplementalContent || [];
    for (const content of supplementalContent) {
      await context.supplementalContentEmitter?.(content);
    }
    functionResponses.push({
      name: call.name,
      id: call.id,
      response: stripInternalToolFields(response)
    });

    if (response?._middleware?.stopBatch) {
      break;
    }
  }

  if (functionResponses.length > 0 && session) {
    session.sendToolResponse({ functionResponses });
  }

  return traces;
};
