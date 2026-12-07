import { generateImage } from './genai';
import { AttachedFile, AttachmentContext, SystemLog } from '../types/gemini-live';

export interface ToolExecutionContext {
  addLog: (type: SystemLog['type'], message: string, details?: any) => void;
  onVisualizingChanged?: (isVisualizing: boolean) => void;
  onImageGenerated?: (imageUrl: string) => void;
  onDiagramGenerated?: (code: string) => void;
  onMemoriesUpdated?: (memories: any[]) => void;
  onDashboardUpdated?: (data: { headlines: string[]; weather: any }) => void;
  electronAPI: any;
  apiKey: string;
  onYouTubePlay?: (videoId: string) => void;
  getAttachedFiles?: () => AttachedFile[];
  getAttachmentContext?: () => AttachmentContext | null;
  cleanup: () => void;
}

export const handleToolCalls = async (
  toolCalls: any[],
  session: any,
  context: ToolExecutionContext,
) => {
  const {
    addLog,
    onVisualizingChanged,
    onImageGenerated,
    onDiagramGenerated,
    onMemoriesUpdated,
    onDashboardUpdated,
    electronAPI,
    apiKey,
    onYouTubePlay,
    cleanup,
  } = context;

  for (const call of toolCalls) {
    if (call.name === 'generate_image') {
      const { prompt } = call.args as any;
      addLog('tool', 'Invoking image generation', { prompt });

      onVisualizingChanged?.(true);
      try {
        const imageUrl = await generateImage(prompt, apiKey);
        if (imageUrl) {
          addLog('success', 'Image generated successfully');
          onImageGenerated?.(imageUrl);

          onVisualizingChanged?.(false);
          await electronAPI.invoke('save-image', {
            base64Data: imageUrl,
            mimeType: 'image/png',
          });

          session.sendToolResponse({
            functionResponses: [{
              name: 'generate_image',
              id: call.id,
              response: { result: 'Image generated and auto-saved to Downloads folder.' },
            }],
          });
        }
      } catch (err: any) {
        console.error('Image generation/save failed:', err);
        onVisualizingChanged?.(false);
      }
    } else if (call.name === 'render_diagram') {
      const { title, type, nodes, edges, layout } = call.args as any;
      addLog('tool', `Rendering ${type} diagram: ${title}`, { nodeCount: nodes?.length, edgeCount: edges?.length });
      onVisualizingChanged?.(true);

      const diagramJson = JSON.stringify({ title, type, nodes, edges, layout: layout || 'TB' });
      onDiagramGenerated?.(diagramJson);
      onVisualizingChanged?.(false);

      session.sendToolResponse({
        functionResponses: [{
          name: 'render_diagram',
          id: call.id,
          response: { result: `${type} diagram "${title}" rendered successfully in the Visual Intelligence Hub.` },
        }],
      });
    } else if (call.name === 'store_memory') {
      const { content, category } = call.args as any;
      addLog('tool', 'Storing information to memory', { category });

      const newMemory = {
        id: Date.now().toString(),
        content,
        category: category || 'personal',
        timestamp: Date.now(),
      };

      try {
        const currentMemories = await electronAPI.invoke('load-memories');
        const updated = [newMemory, ...currentMemories];
        await electronAPI.invoke('save-memories', updated);
        onMemoriesUpdated?.(updated);
        session.sendToolResponse({
          functionResponses: [{
            name: 'store_memory',
            id: call.id,
            response: { result: 'Memory stored successfully.' },
          }],
        });
      } catch (err) {
        console.error('Store memory failed:', err);
      }
    } else if (call.name === 'get_memories') {
      addLog('tool', 'Retrieving stored memories');

      try {
        const currentMemories = await electronAPI.invoke('load-memories');
        session.sendToolResponse({
          functionResponses: [{
            name: 'get_memories',
            id: call.id,
            response: { memories: currentMemories },
          }],
        });
      } catch (err) {
        console.error('Get memories failed:', err);
      }
    } else if (call.name === 'send_whatsapp') {
      const { contactName, message } = call.args as any;
      addLog('tool', 'Initiating WhatsApp automation', {
        contact: contactName,
        messageLength: message.length,
      });

      try {
        addLog('info', 'Opening WhatsApp and simulating keyboard inputs...');
        const result = await electronAPI.invoke('send-whatsapp-keyboard', {
          name: contactName,
          message,
        });

        if (result.success) {
          addLog('success', `WhatsApp message sent to ${contactName}`);

          if (result.output) {
            console.log('[WhatsApp Automation] PowerShell Output:', result.output);
          }

          session.sendToolResponse({
            functionResponses: [{
              name: 'send_whatsapp',
              id: call.id,
              response: {
                result: `Message successfully sent to ${contactName}. The automation sequence completed without errors.`,
                details: result.output || 'Keyboard automation executed',
                method: result.method || 'keyboard_simulation',
              },
            }],
          });
        } else {
          addLog('error', `WhatsApp automation failed: ${result.error || 'Unknown error'}`);

          if (result.stdout || result.stderr) {
            console.error('[WhatsApp Automation] PowerShell STDOUT:', result.stdout);
            console.error('[WhatsApp Automation] PowerShell STDERR:', result.stderr);
          }

          session.sendToolResponse({
            functionResponses: [{
              name: 'send_whatsapp',
              id: call.id,
              response: {
                error: `Failed to send message to ${contactName}. ${result.error || 'Unknown automation error'}. Please make sure WhatsApp Desktop is installed and the contact name matches exactly.`,
                diagnostics: {
                  stdout: result.stdout,
                  stderr: result.stderr,
                },
              },
            }],
          });
        }
      } catch (err: any) {
        addLog('error', `WhatsApp tool crashed: ${err.message}`);
        console.error('[WhatsApp Automation] Critical Error:', err);
        session.sendToolResponse({
          functionResponses: [{
            name: 'send_whatsapp',
            id: call.id,
            response: {
              error: `Critical error: ${err.message}. WhatsApp automation could not execute.`,
            },
          }],
        });
      }
    } else if (call.name === 'read_attached_files') {
      addLog('tool', 'Reading attached files');

      try {
        const attachedFiles = context.getAttachedFiles ? context.getAttachedFiles() : [];
        const attachmentContext = context.getAttachmentContext ? context.getAttachmentContext() : null;

        if (!attachmentContext && attachedFiles.length === 0) {
          addLog('info', 'No files currently attached');
          session.sendToolResponse({
            functionResponses: [{
              name: 'read_attached_files',
              id: call.id,
              response: {
                result: 'No files are currently attached. User needs to click "Add Files" button to attach files first.',
                fileCount: 0,
              },
            }],
          });
        } else {
          const filesInfo = attachmentContext?.files?.length
            ? attachmentContext.files.map((file, idx) => ({
                index: idx + 1,
                name: file.name,
                type: file.mimeType,
                sizeKB: file.sizeKB,
                delivery: file.delivery,
                contextSummary: file.contextSummary,
              }))
            : attachedFiles.map((file, idx) => ({
                index: idx + 1,
                name: file.name,
                type: file.mimeType,
                sizeKB: file.data ? Math.round((file.data.length * 0.75) / 1024) : 0,
                delivery: file.mimeType.startsWith('image/') ? 'live-video' : 'preprocessed-context',
              }));

          addLog('success', `Found ${filesInfo.length} attachment(s) in the latest upload context`);

          session.sendToolResponse({
            functionResponses: [{
              name: 'read_attached_files',
              id: call.id,
              response: {
                result: `Found ${filesInfo.length} attachment(s) from the latest uploaded batch. Non-image files were preprocessed into trusted context, and image files were streamed as live visual context when available.`,
                fileCount: filesInfo.length,
                files: filesInfo,
                preparedContext: attachmentContext?.contextSummary || null,
                note: 'Use the prepared attachment context for documents, audio, and text files. Use live visual context for image attachments.',
              },
            }],
          });
        }
      } catch (err: any) {
        addLog('error', `Failed to read attached files: ${err.message}`);
        session.sendToolResponse({
          functionResponses: [{
            name: 'read_attached_files',
            id: call.id,
            response: {
              error: `Failed to access attached files: ${err.message}`,
            },
          }],
        });
      }
    } else if (call.name === 'turn_off') {
      addLog('warning', 'AI initiating self-shutdown sequence...');
      setTimeout(() => {
        cleanup();
      }, 2000);

      session.sendToolResponse({
        functionResponses: [{
          name: 'turn_off',
          id: call.id,
          response: { success: true, message: 'Shutdown initiated.' },
        }],
      });
    } else if (call.name === 'execute_shell_command') {
      const { command } = call.args as any;
      addLog('tool', 'Executing system command', { command });

      const result = await electronAPI.invoke('system-exec-command', { command });
      session.sendToolResponse({
        functionResponses: [{
          name: 'execute_shell_command',
          id: call.id,
          response: { result },
        }],
      });
    } else if (call.name === 'manage_files') {
      const { operation, path, content } = call.args as any;
      addLog('tool', `File system operation: ${operation}`, { path });

      try {
        const result = await electronAPI.invoke('system-fs-op', { operation, path, content });
        session.sendToolResponse({
          functionResponses: [{
            name: 'manage_files',
            id: call.id,
            response: { result },
          }],
        });
      } catch (err: any) {
        session.sendToolResponse({
          functionResponses: [{
            name: 'manage_files',
            id: call.id,
            response: { error: err.message },
          }],
        });
      }
    } else if (call.name === 'open_item') {
      const { target } = call.args as any;
      addLog('tool', 'Opening system item', { target });

      await electronAPI.invoke('system-open', { target });
      session.sendToolResponse({
        functionResponses: [{
          name: 'open_item',
          id: call.id,
          response: { result: 'Opened successfully' },
        }],
      });
    } else if (call.name === 'update_dashboard') {
      const { headlines, weather } = call.args as any;
      addLog('success', 'AI updated the dashboard with new headlines and weather');

      onDashboardUpdated?.({ headlines, weather });

      session.sendToolResponse({
        functionResponses: [{
          name: 'update_dashboard',
          id: call.id,
          response: { result: 'Dashboard updated successfully.' },
        }],
      });
    } else if (call.name === 'get_clipboard') {
      addLog('tool', 'Reading clipboard contents');
      const result = await electronAPI.invoke('clipboard-read');
      session.sendToolResponse({
        functionResponses: [{
          name: 'get_clipboard',
          id: call.id,
          response: result,
        }],
      });
    } else if (call.name === 'set_clipboard') {
      const { text, html } = call.args as any;
      addLog('tool', 'Writing to clipboard', { textLength: text?.length });
      const result = await electronAPI.invoke('clipboard-write', { text, html });
      session.sendToolResponse({
        functionResponses: [{
          name: 'set_clipboard',
          id: call.id,
          response: result,
        }],
      });
    } else if (call.name === 'take_screenshot') {
      addLog('tool', 'Capturing screenshot');
      const result = await electronAPI.invoke('take-screenshot');
      if (result.success) {
        addLog('success', 'Screenshot captured successfully');
        onImageGenerated?.(`data:${result.mimeType};base64,${result.data}`);
      }
      session.sendToolResponse({
        functionResponses: [{
          name: 'take_screenshot',
          id: call.id,
          response: result.success
            ? { result: 'Screenshot captured. I can now see your screen.', imageData: result.data }
            : { error: result.error },
        }],
      });
    } else if (call.name === 'send_notification') {
      const { title, body } = call.args as any;
      addLog('tool', 'Sending system notification', { title });
      const result = await electronAPI.invoke('send-notification', { title, body });
      session.sendToolResponse({
        functionResponses: [{
          name: 'send_notification',
          id: call.id,
          response: result,
        }],
      });
    } else if (call.name === 'http_request') {
      const { url, method, headers, body } = call.args as any;
      addLog('tool', `Making HTTP ${method || 'GET'} request`, { url });
      const result = await electronAPI.invoke('http-fetch', { url, method, headers, body });
      session.sendToolResponse({
        functionResponses: [{
          name: 'http_request',
          id: call.id,
          response: result,
        }],
      });
    } else if (call.name === 'get_system_info') {
      addLog('tool', 'Fetching detailed system information');
      const result = await electronAPI.invoke('get-detailed-system-info');
      session.sendToolResponse({
        functionResponses: [{
          name: 'get_system_info',
          id: call.id,
          response: result,
        }],
      });
    } else if (call.name === 'get_processes') {
      addLog('tool', 'Getting running processes');
      const result = await electronAPI.invoke('get-processes');
      session.sendToolResponse({
        functionResponses: [{
          name: 'get_processes',
          id: call.id,
          response: { processes: result },
        }],
      });
    } else if (call.name === 'kill_process') {
      const { pid } = call.args as any;
      addLog('warning', `Terminating process PID: ${pid}`);
      const result = await electronAPI.invoke('kill-process', { pid });
      session.sendToolResponse({
        functionResponses: [{
          name: 'kill_process',
          id: call.id,
          response: result,
        }],
      });
    } else if (call.name === 'window_control') {
      const { action } = call.args as any;
      addLog('tool', `Window control: ${action}`);
      const result = await electronAPI.invoke('window-control', { action });
      session.sendToolResponse({
        functionResponses: [{
          name: 'window_control',
          id: call.id,
          response: result,
        }],
      });
    } else if (call.name === 'keyboard_press') {
      const { key } = call.args as any;
      addLog('tool', `Pressing keyboard key: ${key}`);
      const result = await electronAPI.invoke('keyboard-press', { key });
      session.sendToolResponse({
        functionResponses: [{
          name: 'keyboard_press',
          id: call.id,
          response: result,
        }],
      });
    } else if (call.name === 'keyboard_type') {
      const { text, pressEnter } = call.args as any;
      addLog('tool', `Typing text${pressEnter ? ' and pressing Enter' : ''}`, { textLength: text?.length });
      const result = await electronAPI.invoke('keyboard-type', { text, pressEnter: pressEnter || false });
      session.sendToolResponse({
        functionResponses: [{
          name: 'keyboard_type',
          id: call.id,
          response: result,
        }],
      });
    } else if (call.name === 'play_youtube_video') {
      const { query } = call.args as any;
      addLog('tool', `Searching YouTube for: ${query}`);

      try {
        const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
        const response = await electronAPI.invoke('http-fetch', { url: searchUrl });

        if (response.success) {
          const matches = response.data.match(/\/watch\?v=([a-zA-Z0-9_-]{11})/);
          if (matches && matches[1]) {
            const videoId = matches[1];
            addLog('success', 'Found video. Playing now...');
            onYouTubePlay?.(videoId);

            session.sendToolResponse({
              functionResponses: [{
                name: 'play_youtube_video',
                id: call.id,
                response: { result: 'Video found and playing in the app player.', videoId },
              }],
            });
          } else {
            throw new Error('Could not find a valid video in search results.');
          }
        } else {
          throw new Error('Failed to search YouTube.');
        }
      } catch (err: any) {
        addLog('error', `YouTube search failed: ${err.message}`);
        session.sendToolResponse({
          functionResponses: [{
            name: 'play_youtube_video',
            id: call.id,
            response: { error: err.message },
          }],
        });
      }
    }
  }
};
