/**
 * ═══════════════════════════════════════════════════
 *  FILE SYSTEM EXECUTOR — fs_read, fs_write, fs_edit
 * ═══════════════════════════════════════════════════
 *
 * Extracted from file-executor.ts (manage_files operations).
 * Safety: output truncation at 200K chars, fs_edit unique-match validation.
 */

import { SkillExecutor, ToolExecutionContext, ToolExecutionResult } from '../types';
import { DIRECT_VOICE_MAX_OUTPUT_CHARS } from '../guardrails';

const MAX_OUTPUT_CHARS = 200_000;

function isProtectedSoulOrCompanionPath(targetPath: string): boolean {
  const normalized = String(targetPath || '').replace(/\//g, '\\').toLowerCase();
  return (
    normalized.includes('\\.cortexa\\soul.md') ||
    normalized.includes('\\.cortexa\\personas') ||
    normalized.includes('\\.cortexa\\companion-settings.json')
  );
}

export const fsExecutor: SkillExecutor = {
  execute: async (toolName: string, args: any, context: ToolExecutionContext): Promise<ToolExecutionResult> => {
    const { electronAPI, addLog } = context;

    switch (toolName) {
      // ────────────────────────────────────────────────
      // fs_read — Read file content or list directory
      // ────────────────────────────────────────────────
      case 'fs_read': {
        const { path, offset, limit } = args;

        if (!path || typeof path !== 'string') {
          return { success: false, error: 'Path is required and must be a string.' };
        }
        if (isProtectedSoulOrCompanionPath(path)) {
          return {
            success: false,
            error: 'Protected Soul/Companion configuration files cannot be modified silently by AI tools. Ask the user with ask_user or let them edit in the Soul & Companions panel.',
          };
        }

        addLog('tool', `fs_read`, { path });

        try {
          // First check if path exists
          const existsResult = await electronAPI.invoke('system-fs-op', {
            operation: 'exists',
            path
          });

          if (!existsResult || existsResult.error) {
            return { success: false, error: `Path does not exist: ${path}` };
          }

          // Try read-dir first; if it fails, read as file
          try {
            const dirResult = await electronAPI.invoke('system-fs-op', {
              operation: 'read-dir',
              path
            });

            let output = typeof dirResult === 'string' ? dirResult : JSON.stringify(dirResult, null, 2);
            const maxOutputChars = context.voiceAssistantMode === 'unified' || context.voiceAssistantMode === 'direct'
              ? (context.maxToolOutputChars || DIRECT_VOICE_MAX_OUTPUT_CHARS)
              : MAX_OUTPUT_CHARS;
            if (output.length > maxOutputChars) {
              output = output.substring(0, maxOutputChars) + `\n\n[OUTPUT TRUNCATED at ${maxOutputChars.toLocaleString()} chars]`;
            }
            return { success: true, result: output };
          } catch {
            // Not a directory — read as file
          }

          const fileResult = await electronAPI.invoke('system-fs-op', {
            operation: 'read-file',
            path
          });

          if (fileResult?.error) {
            return { success: false, error: fileResult.error };
          }

          let content = typeof fileResult === 'string' ? fileResult : (fileResult?.content || fileResult?.result || JSON.stringify(fileResult));

          // Apply offset/limit for large files
          if (typeof content === 'string' && (offset || limit)) {
            const lines = content.split('\n');
            const startLine = Math.max(0, (offset || 1) - 1);
            const maxLines = limit || 2000;
            const slicedLines = lines.slice(startLine, startLine + maxLines);

            content = slicedLines
              .map((line: string, idx: number) => `${startLine + idx + 1}: ${line}`)
              .join('\n');

            if (startLine + maxLines < lines.length) {
              content += `\n\n[Showing lines ${startLine + 1}-${startLine + maxLines} of ${lines.length} total]`;
            }
          }

          // Safety: truncate massive output
          const maxOutputChars = context.voiceAssistantMode === 'unified' || context.voiceAssistantMode === 'direct'
            ? (context.maxToolOutputChars || DIRECT_VOICE_MAX_OUTPUT_CHARS)
            : MAX_OUTPUT_CHARS;
          if (content.length > maxOutputChars) {
            content = content.substring(0, maxOutputChars) + `\n\n[OUTPUT TRUNCATED at ${maxOutputChars.toLocaleString()} chars]`;
          }

          return { success: true, result: content };
        } catch (err: any) {
          return { success: false, error: `Failed to read: ${err.message}` };
        }
      }

      // ────────────────────────────────────────────────
      // fs_write — Create/overwrite file or create directory
      // ────────────────────────────────────────────────
      case 'fs_write': {
        const { path, content, isDirectory } = args;

        if (!path || typeof path !== 'string') {
          return { success: false, error: 'Path is required and must be a string.' };
        }
        if (isProtectedSoulOrCompanionPath(path)) {
          return {
            success: false,
            error: 'Protected Soul/Companion configuration files cannot be modified silently by AI tools. Ask the user with ask_user or let them edit in the Soul & Companions panel.',
          };
        }

        addLog('tool', `fs_write`, { path, isDirectory: !!isDirectory });

        try {
          if (isDirectory) {
            const result = await electronAPI.invoke('system-fs-op', {
              operation: 'create-dir',
              path
            });
            return { success: true, result: result?.result || `Directory created: ${path}` };
          }

          // Auto-create parent directories
          const parentDir = path.replace(/[\\/][^\\/]+$/, '');
          if (parentDir && parentDir !== path) {
            try {
              await electronAPI.invoke('system-fs-op', {
                operation: 'create-dir',
                path: parentDir
              });
            } catch {
              // Parent dir might already exist
            }
          }

          const result = await electronAPI.invoke('system-fs-op', {
            operation: 'write-file',
            path,
            content: content || ''
          });

          if (result?.error) {
            return { success: false, error: result.error };
          }

          return { success: true, result: result?.result || `File written: ${path}` };
        } catch (err: any) {
          return { success: false, error: `Failed to write: ${err.message}` };
        }
      }

      // ────────────────────────────────────────────────
      // fs_edit — Surgical search & replace in file
      // ────────────────────────────────────────────────
      case 'fs_edit': {
        const { path, old_text, new_text } = args;

        if (!path || typeof path !== 'string') {
          return { success: false, error: 'Path is required.' };
        }
        if (isProtectedSoulOrCompanionPath(path)) {
          return {
            success: false,
            error: 'Protected Soul/Companion configuration files cannot be modified silently by AI tools. Ask the user with ask_user or let them edit in the Soul & Companions panel.',
          };
        }
        if (!old_text || typeof old_text !== 'string') {
          return { success: false, error: 'old_text is required.' };
        }
        if (typeof new_text !== 'string') {
          return { success: false, error: 'new_text is required (can be empty string for deletion).' };
        }

        addLog('tool', `fs_edit`, { path, matchLength: old_text.length });

        try {
          // Step 1: Read the file
          const fileResult = await electronAPI.invoke('system-fs-op', {
            operation: 'read-file',
            path
          });

          const fileContent = typeof fileResult === 'string' ? fileResult : (fileResult?.content || fileResult?.result);

          if (typeof fileContent !== 'string') {
            return { success: false, error: `Could not read file at: ${path}` };
          }

          // Step 2: Validate unique match
          const occurrences = fileContent.split(old_text).length - 1;

          if (occurrences === 0) {
            return {
              success: false,
              error: `old_text not found in file. The exact text does not exist in ${path}. Read the file first with fs_read.`,
              errorCode: 'INVALID_ARGS',
              errorCategory: 'permanent'
            };
          }

          if (occurrences > 1) {
            return {
              success: false,
              error: `old_text appears ${occurrences} times. Provide a longer/more specific snippet that appears exactly once.`,
              errorCode: 'INVALID_ARGS',
              errorCategory: 'permanent'
            };
          }

          // Step 3: Replace and write back
          const updatedContent = fileContent.replace(old_text, new_text);

          const writeResult = await electronAPI.invoke('system-fs-op', {
            operation: 'write-file',
            path,
            content: updatedContent
          });

          if (writeResult?.error) {
            return { success: false, error: writeResult.error };
          }

          return {
            success: true,
            result: `File edited successfully. Replaced ${old_text.length} chars with ${new_text.length} chars in ${path}.`
          };
        } catch (err: any) {
          return { success: false, error: `Failed to edit file: ${err.message}` };
        }
      }

      default:
        return { success: false, error: `Tool ${toolName} not handled by FsExecutor` };
    }
  }
};
