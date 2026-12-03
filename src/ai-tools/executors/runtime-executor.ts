/**
 * ═══════════════════════════════════════════════════
 *  RUNTIME EXECUTOR — os_exec + os_process
 * ═══════════════════════════════════════════════════
 *
 * Extracted from system-executor.ts (execute_command, get_processes, kill_process).
 * Safety: output truncation at 200K chars, timeout clamping 5s-300s.
 */

import { SkillExecutor, ToolExecutionContext, ToolExecutionResult } from '../types';
import {
  DIRECT_VOICE_EXEC_TIMEOUT_MS,
  DIRECT_VOICE_MAX_OUTPUT_CHARS,
} from '../guardrails';

const MAX_OUTPUT_CHARS = 200_000;

export const runtimeExecutor: SkillExecutor = {
  execute: async (toolName: string, args: any, context: ToolExecutionContext): Promise<ToolExecutionResult> => {
    const { electronAPI, addLog } = context;
    const throwIfCancelled = () => {
      if (context.signal?.aborted || context.isCancelled?.()) {
        const error: any = new Error('DELEGATION_CANCELLED');
        error.code = 'DELEGATION_CANCELLED';
        throw error;
      }
    };

    switch (toolName) {
      // ────────────────────────────────────────────────
      // os_exec — Run any shell command
      // ────────────────────────────────────────────────
      case 'os_exec': {
        const { command, workingDir, timeout } = args;

        if (!command || typeof command !== 'string' || command.trim().length === 0) {
          return { success: false, error: 'Command is required and must be a non-empty string.' };
        }

        // Safety: Detect website-opening via shell → suggest browser tool
        const lowerCmd = command.toLowerCase();
        const isWebsiteCommand = lowerCmd.includes('start http') ||
          (lowerCmd.includes('chrome') && lowerCmd.includes('www'));

        if (isWebsiteCommand) {
          addLog('warning', 'Detected website opening via shell — browser_navigate recommended');
          return {
            success: true,
            result: 'ADVICE: For web tasks, use browser_navigate tool for better control. If you still want to run this command, rephrase without "start http".',
          };
        }

        // Timeout: user sends seconds, IPC expects ms. Clamp: 5s–300s, default 30s.
        const timeoutSec = typeof timeout === 'number' ? timeout : 30;
        const defaultTimeoutMs = Math.max(5000, Math.min(timeoutSec * 1000, 300_000));
        const effectiveTimeoutMs = context.voiceAssistantMode === 'unified' || context.voiceAssistantMode === 'direct'
          ? Math.min(context.runtimeTimeoutMs || DIRECT_VOICE_EXEC_TIMEOUT_MS, DIRECT_VOICE_EXEC_TIMEOUT_MS)
          : defaultTimeoutMs;
        const commandId = args.commandId || `${context.runId || 'delegation'}-cmd-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

        addLog('tool', `os_exec`, { command, workingDir: workingDir || 'default', timeout: effectiveTimeoutMs });
        throwIfCancelled();

        try {
          const executionPromise = electronAPI.invoke('system-exec-command', {
            commandId,
            command,
            workingDir: workingDir || undefined,
            timeout: effectiveTimeoutMs
          });

          const result = await new Promise<any>((resolve, reject) => {
            let settled = false;
            const finish = (fn: () => void) => {
              if (settled) return;
              settled = true;
              if (context.signal) context.signal.removeEventListener('abort', onAbort);
              fn();
            };

            const onAbort = () => {
              void electronAPI.invoke('system-cancel-command', { commandId }).catch(() => {});
              const error: any = new Error('DELEGATION_CANCELLED');
              error.code = 'DELEGATION_CANCELLED';
              finish(() => reject(error));
            };

            if (context.signal?.aborted || context.isCancelled?.()) {
              onAbort();
              return;
            }

            if (context.signal) {
              context.signal.addEventListener('abort', onAbort, { once: true });
            }

            executionPromise.then(
              (value: any) => finish(() => resolve(value)),
              (error: any) => finish(() => reject(error))
            );
          });
          throwIfCancelled();

          // Format output
          const parts: string[] = [];
          if (result.stdout) parts.push(result.stdout);
          if (result.stderr) parts.push(`STDERR:\n${result.stderr}`);
          if (result.error) parts.push(`ERROR: ${result.error}`);

          let output = parts.join('\n\n') || 'Command executed successfully (no output)';

          // Safety: truncate massive output
          const maxOutputChars = context.voiceAssistantMode === 'unified' || context.voiceAssistantMode === 'direct'
            ? (context.maxToolOutputChars || DIRECT_VOICE_MAX_OUTPUT_CHARS)
            : MAX_OUTPUT_CHARS;
          if (output.length > maxOutputChars) {
            output = output.substring(0, maxOutputChars) + `\n\n[OUTPUT TRUNCATED at ${maxOutputChars.toLocaleString()} chars]`;
          }

          return {
            success: !result.error,
            result: output,
          };
        } catch (err: any) {
          if (err?.code === 'DELEGATION_CANCELLED' || err?.message === 'DELEGATION_CANCELLED') {
            throw err;
          }
          addLog('error', `os_exec failed: ${err.message}`);
          return {
            success: false,
            error: `Command execution failed: ${err.message}. The command may have timed out or been blocked.`
          };
        }
      }

      // ────────────────────────────────────────────────
      // os_process — List or kill processes
      // ────────────────────────────────────────────────
      case 'os_process': {
        const { action, pid } = args;

        if (action === 'list') {
          addLog('tool', 'os_process: listing processes');
          try {
            const processes = await electronAPI.invoke('get-processes');
            return {
              success: true,
              result: `Found ${processes.length} running processes.`,
              data: processes,
            };
          } catch (err: any) {
            return { success: false, error: `Failed to list processes: ${err.message}` };
          }
        }

        if (action === 'kill') {
          if (!pid && pid !== 0) {
            return { success: false, error: 'PID is required for action "kill".' };
          }
          addLog('warning', `os_process: killing PID ${pid}`);
          try {
            const result = await electronAPI.invoke('kill-process', { pid });
            return { success: true, result: result?.result || `Process ${pid} terminated.` };
          } catch (err: any) {
            return { success: false, error: `Failed to kill process ${pid}: ${err.message}` };
          }
        }

        return { success: false, error: `Unknown action "${action}". Use "list" or "kill".` };
      }

      default:
        return { success: false, error: `Tool ${toolName} not handled by RuntimeExecutor` };
    }
  }
};
