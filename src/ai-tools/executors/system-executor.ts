import { SkillExecutor, ToolExecutionContext, ToolExecutionResult } from '../types';

export const systemToolsExecutor: SkillExecutor = {
  execute: async (toolName: string, args: any, context: ToolExecutionContext): Promise<ToolExecutionResult> => {
    const { electronAPI, addLog } = context;

    switch (toolName) {

      // ─── SCREENSHOT ──────────────────────────────────────────────────────────
      case 'take_screenshot': {
        addLog('tool', 'Capturing screen (Compressed for AI)...');
        try {
          const result = await electronAPI.invoke('desktop-screenshot');

          if (!result.success || !result.data) {
            return {
              success: false,
              error: result.error || 'Screenshot failed — screen capture returned no data.',
              errorCode: 'UNKNOWN_ERROR',
              errorCategory: 'transient',
              retryable: true,
            };
          }

          addLog('success', 'Screenshot captured & compressed — analyzing...');
          return {
            success: true,
            result: 'Screenshot taken (Compressed JPEG). Analyzing screen content now.',
            _screenshotForVision: {
              data: result.data,
              mimeType: 'image/jpeg',
            },
          };
        } catch (err: any) {
          return {
            success: false,
            error: `Screenshot crashed: ${err.message}`,
            errorCode: 'UNKNOWN_ERROR',
            errorCategory: 'transient',
            retryable: true,
          };
        }
      }

      // ─── CLIPBOARD READ ──────────────────────────────────────────────────────
      case 'clipboard_read': {
        addLog('tool', 'Reading clipboard...');
        try {
          const result = await electronAPI.invoke('clipboard-read');

          if (result.error) {
            return {
              success: false,
              error: result.error,
              errorCode: 'UNKNOWN_ERROR',
              errorCategory: 'transient',
              retryable: true,
            };
          }

          const text = result.text || '';
          const hasImage = !!result.image;

          if (!text && !hasImage) {
            addLog('info', 'Clipboard is empty');
            return { success: true, result: 'Clipboard is empty.', data: { text: '', hasImage: false } };
          }

          addLog('success', `Clipboard read — ${text.length} characters`);
          return {
            success: true,
            result: text || '(clipboard contains an image, not text)',
            data: { text, hasImage },
          };
        } catch (err: any) {
          return {
            success: false,
            error: `Clipboard read failed: ${err.message}`,
            errorCode: 'UNKNOWN_ERROR',
            errorCategory: 'transient',
            retryable: true,
          };
        }
      }

      // ─── CLIPBOARD WRITE ─────────────────────────────────────────────────────
      case 'clipboard_write': {
        const { text } = args;

        if (!text) {
          return {
            success: false,
            error: 'text is required.',
            errorCode: 'INVALID_ARGS',
            errorCategory: 'permanent',
            retryable: false,
          };
        }

        addLog('tool', `Copying to clipboard (${text.length} chars)`);
        try {
          const result = await electronAPI.invoke('clipboard-write', { text });

          if (result.error) {
            return {
              success: false,
              error: result.error,
              errorCode: 'UNKNOWN_ERROR',
              errorCategory: 'transient',
              retryable: true,
            };
          }

          addLog('success', 'Clipboard updated');
          return {
            success: true,
            result: `Copied to clipboard: "${text.length > 80 ? text.substring(0, 80) + '...' : text}"`,
          };
        } catch (err: any) {
          return {
            success: false,
            error: `Clipboard write failed: ${err.message}`,
            errorCode: 'UNKNOWN_ERROR',
            errorCategory: 'transient',
            retryable: true,
          };
        }
      }

      // ─── SEND NOTIFICATION ───────────────────────────────────────────────────
      case 'send_notification': {
        const { title, body } = args;

        if (!title || !body) {
          return {
            success: false,
            error: 'title and body are both required.',
            errorCode: 'INVALID_ARGS',
            errorCategory: 'permanent',
            retryable: false,
          };
        }

        addLog('tool', `Sending notification: "${title}"`);
        try {
          const result = await electronAPI.invoke('send-notification', { title, body });

          if (result.error) {
            return {
              success: false,
              error: result.error,
              errorCode: 'UNKNOWN_ERROR',
              errorCategory: 'transient',
              retryable: true,
            };
          }

          addLog('success', `Notification sent: "${title}"`);
          return {
            success: true,
            result: `Desktop notification sent — Title: "${title}", Message: "${body}"`,
          };
        } catch (err: any) {
          return {
            success: false,
            error: `Notification failed: ${err.message}`,
            errorCode: 'UNKNOWN_ERROR',
            errorCategory: 'transient',
            retryable: true,
          };
        }
      }

      default:
        return {
          success: false,
          error: `Tool "${toolName}" not handled by SystemToolsExecutor`,
        };
    }
  },
};
