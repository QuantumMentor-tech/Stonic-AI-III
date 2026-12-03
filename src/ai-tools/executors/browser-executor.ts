/**
 * ═══════════════════════════════════════════════════
 *  BROWSER AUTOMATION EXECUTOR — 46 Tools IPC Bridge
 * ═══════════════════════════════════════════════════
 *
 * Routes all 46 browser tool calls to the Electron Main Process.
 * All browser tools return STRUCTURED JSON responses from browser-manager.js.
 */

import { SkillExecutor, ToolExecutionContext, ToolExecutionResult } from '../types';

export const browserAutomationExecutor: SkillExecutor = {
  execute: async (toolName: string, args: any, context: ToolExecutionContext): Promise<ToolExecutionResult> => {
    const { electronAPI, addLog } = context;

    try {
      let result: any;

      switch (toolName) {

        // ═══════════════════════════════════════════════════
        //  1. NAVIGATION
        // ═══════════════════════════════════════════════════
        case 'browser_navigate':
          addLog('tool', `🌐 Navigating to: ${args.url}`);
          result = await electronAPI.invoke('browser-navigate', args.url);
          break;

        case 'browser_go_back':
          addLog('tool', '⬅️ Going back...');
          result = await electronAPI.invoke('browser-go-back');
          break;

        case 'browser_go_forward':
          addLog('tool', '➡️ Going forward...');
          result = await electronAPI.invoke('browser-go-forward');
          break;

        case 'browser_reload':
          addLog('tool', '🔄 Reloading page...');
          result = await electronAPI.invoke('browser-reload');
          break;

        // ═══════════════════════════════════════════════════
        //  2. SNAPSHOT & CONTENT
        // ═══════════════════════════════════════════════════
        case 'browser_snapshot':
          addLog('tool', '📋 Capturing page snapshot...');
          result = await electronAPI.invoke('browser-snapshot', args.includeScreenshot || false);
          break;

        case 'browser_get_html':
          addLog('tool', `📄 Getting HTML${args.selector ? ` from: ${args.selector}` : ' (full page)'}`);
          result = await electronAPI.invoke('browser-get-html', {
            selector: args.selector || null,
            maxChars: args.maxChars || 100000
          });
          break;

        case 'browser_query_selector':
          addLog('tool', `🔍 Query selector: ${args.selector}`);
          result = await electronAPI.invoke('browser-query-selector', {
            selector: args.selector,
            limit: args.limit || 20,
            maxTextChars: args.maxTextChars || 500
          });
          break;

        case 'browser_extract_text':
          addLog('tool', `📝 Extracting text${args.selector ? ` from: ${args.selector}` : ' from page'}`);
          result = await electronAPI.invoke('browser-extract', args.selector || null);
          break;

        case 'browser_screenshot': {
          addLog('tool', '📸 Taking browser screenshot...');
          result = await electronAPI.invoke('browser-screenshot', {
            fullPage: args.fullPage || false,
            selector: args.selector
          });
          // CRITICAL: Inject as inlineData image part so AI can visually see the page
          if (result?.success && result?.data?.image) {
            const mimeType = result?.data?.mimeType || 'image/jpeg';
            return {
              success: true,
              toolName: 'browser_screenshot',
              result: result.result || 'Browser screenshot captured. I am now looking at the page visually.',
              _screenshotForVision: {
                data: result.data.image,
                mimeType: mimeType
              }
            };
          }
          break;
        }

        // ═══════════════════════════════════════════════════
        //  3. INTERACTIONS
        // ═══════════════════════════════════════════════════
        case 'browser_click':
          addLog('tool', `🖱️ ${args.doubleClick ? 'Double-clicking' : 'Clicking'}: ${args.selector}`);
          result = await electronAPI.invoke('browser-click', {
            selector: args.selector,
            doubleClick: args.doubleClick || false,
            button: args.button || 'left',
            modifiers: args.modifiers || [],
            delayMs: args.delayMs || 0
          });
          break;

        case 'browser_type':
          addLog('tool', `⌨️ Typing into: ${args.selector}${args.slowly ? ' (human-like)' : ''}`);
          result = await electronAPI.invoke('browser-type', {
            selector: args.selector,
            text: args.text,
            clearFirst: args.clearFirst !== false,
            slowly: args.slowly || false
          });
          break;

        case 'browser_fill_form':
          addLog('tool', `📝 Filling ${args.fields?.length || 0} form fields...`);
          result = await electronAPI.invoke('browser-fill-form', {
            fields: args.fields,
            timeoutMs: args.timeoutMs || 8000
          });
          break;

        case 'browser_hover':
          addLog('tool', `🔍 Hovering over: ${args.selector}`);
          result = await electronAPI.invoke('browser-hover', { selector: args.selector });
          break;

        case 'browser_select':
          addLog('tool', `📝 Selecting option in: ${args.selector}`);
          result = await electronAPI.invoke('browser-select', {
            selector: args.selector,
            value: args.value
          });
          break;

        case 'browser_press_key':
          addLog('tool', `⌨️ Pressing key: ${args.key}`);
          result = await electronAPI.invoke('browser-press-key', args.key);
          break;

        case 'browser_scroll_into_view':
          addLog('tool', `📍 Scrolling into view: ${args.selector}`);
          result = await electronAPI.invoke('browser-scroll-into-view', { selector: args.selector });
          break;

        case 'browser_highlight':
          addLog('tool', `✨ Highlighting: ${args.selector}`);
          result = await electronAPI.invoke('browser-highlight', { selector: args.selector });
          break;

        // ═══════════════════════════════════════════════════
        //  4. SCROLL
        // ═══════════════════════════════════════════════════
        case 'browser_scroll':
          addLog('tool', `📜 Scrolling: ${args.direction}`);
          result = await electronAPI.invoke('browser-scroll', {
            direction: args.direction,
            amount: args.amount || 500
          });
          break;

        // ═══════════════════════════════════════════════════
        //  5. WAIT
        // ═══════════════════════════════════════════════════
        case 'browser_wait': {
          const waitDesc = args.text ? `text: "${args.text}"` :
                          args.textGone ? `text gone: "${args.textGone}"` :
                          args.url ? `url: ${args.url}` :
                          args.loadState ? `load: ${args.loadState}` :
                          args.jsFunction ? 'JS condition' :
                          args.timeMs ? `${args.timeMs}ms` :
                          args.selector ? `element: ${args.selector}` : '...';
          addLog('tool', `⏳ Waiting for ${waitDesc}`);
          result = await electronAPI.invoke('browser-wait', {
            selector: args.selector,
            state: args.state || 'visible',
            timeout: args.timeout || 10000,
            timeMs: args.timeMs,
            text: args.text,
            textGone: args.textGone,
            url: args.url,
            loadState: args.loadState,
            jsFunction: args.jsFunction
          });
          break;
        }

        // ═══════════════════════════════════════════════════
        //  6. JAVASCRIPT
        // ═══════════════════════════════════════════════════
        case 'browser_execute_script':
          addLog('tool', '⚙️ Running browser script...');
          result = await electronAPI.invoke('browser-execute-script', args.script);
          break;

        // ═══════════════════════════════════════════════════
        //  7. FILE UPLOAD
        // ═══════════════════════════════════════════════════
        case 'browser_upload_file':
          addLog('tool', `📤 Uploading file(s): ${args.filePaths ? args.filePaths.join(', ') : args.filePath}`);
          result = await electronAPI.invoke('browser-upload-file', {
            selector: args.selector || null,
            filePath: args.filePath,
            filePaths: args.filePaths,
            timeoutMs: args.timeoutMs || 30000
          });
          break;

        case 'browser_drag_drop':
          addLog('tool', `↔️ Dragging: ${args.sourceSelector} → ${args.targetSelector}`);
          result = await electronAPI.invoke('browser-drag-drop', {
            sourceSelector: args.sourceSelector,
            targetSelector: args.targetSelector
          });
          break;

        // ═══════════════════════════════════════════════════
        //  8. DOWNLOADS
        // ═══════════════════════════════════════════════════
        case 'browser_wait_download':
          addLog('tool', '⬇️ Waiting for download...');
          result = await electronAPI.invoke('browser-wait-download', {
            timeoutMs: args.timeoutMs || 30000
          });
          break;

        case 'browser_download_by_click':
          addLog('tool', `⬇️ Click-download: ${args.selector}`);
          result = await electronAPI.invoke('browser-download-by-click', {
            selector: args.selector,
            timeoutMs: args.timeoutMs || 30000
          });
          break;

        // ═══════════════════════════════════════════════════
        //  9. DIALOG HANDLING
        // ═══════════════════════════════════════════════════
        case 'browser_handle_dialog':
          addLog('tool', `💬 Handling browser dialog (${args.accept !== false ? 'accept' : 'dismiss'})...`);
          result = await electronAPI.invoke('browser-handle-dialog', {
            accept: args.accept !== false,
            promptText: args.promptText || null,
            timeoutMs: args.timeoutMs || 10000
          });
          break;

        // ═══════════════════════════════════════════════════
        //  10. PDF EXPORT
        // ═══════════════════════════════════════════════════
        case 'browser_save_pdf':
          addLog('tool', '📄 Saving page as PDF...');
          result = await electronAPI.invoke('browser-save-pdf', {
            savePath: args.savePath || null
          });
          break;

        // ═══════════════════════════════════════════════════
        //  11. COOKIE MANAGEMENT
        // ═══════════════════════════════════════════════════
        case 'browser_get_cookies':
          addLog('tool', '🍪 Getting browser cookies...');
          result = await electronAPI.invoke('browser-get-cookies');
          break;

        case 'browser_set_cookie':
          addLog('tool', `🍪 Setting cookie: ${args.cookie?.name}`);
          result = await electronAPI.invoke('browser-set-cookie', { cookie: args.cookie });
          break;

        case 'browser_clear_cookies':
          addLog('tool', '🍪 Clearing all cookies...');
          result = await electronAPI.invoke('browser-clear-cookies');
          break;

        // ═══════════════════════════════════════════════════
        //  12. STORAGE MANAGEMENT
        // ═══════════════════════════════════════════════════
        case 'browser_get_storage':
          addLog('tool', `💾 Getting ${args.kind || 'local'}Storage${args.key ? `["${args.key}"]` : ' (all)'}`);
          result = await electronAPI.invoke('browser-get-storage', {
            kind: args.kind || 'local',
            key: args.key || null
          });
          break;

        case 'browser_set_storage':
          addLog('tool', `💾 Setting ${args.kind || 'local'}Storage["${args.key}"]`);
          result = await electronAPI.invoke('browser-set-storage', {
            key: args.key,
            value: args.value,
            kind: args.kind || 'local'
          });
          break;

        case 'browser_clear_storage':
          addLog('tool', `💾 Clearing ${args.kind || 'local'}Storage...`);
          result = await electronAPI.invoke('browser-clear-storage', {
            kind: args.kind || 'local'
          });
          break;

        // ═══════════════════════════════════════════════════
        //  13. VIEWPORT & DEVICE EMULATION
        // ═══════════════════════════════════════════════════
        case 'browser_resize_viewport':
          addLog('tool', `📐 Resizing viewport to ${args.width}x${args.height}`);
          result = await electronAPI.invoke('browser-resize-viewport', {
            width: args.width,
            height: args.height
          });
          break;

        case 'browser_emulate_device':
          addLog('tool', `📱 Emulating device: ${args.deviceName}`);
          result = await electronAPI.invoke('browser-emulate-device', { deviceName: args.deviceName });
          break;

        case 'browser_emulate_color_scheme':
          addLog('tool', `🌓 Setting color scheme: ${args.scheme}`);
          result = await electronAPI.invoke('browser-emulate-color-scheme', { scheme: args.scheme });
          break;

        case 'browser_set_offline':
          addLog('tool', `📡 Setting browser ${args.offline !== false ? 'OFFLINE' : 'ONLINE'}`);
          result = await electronAPI.invoke('browser-set-offline', { offline: args.offline !== false });
          break;

        case 'browser_set_extra_headers':
          addLog('tool', `🔧 Setting extra HTTP headers: ${Object.keys(args.headers || {}).join(', ')}`);
          result = await electronAPI.invoke('browser-set-extra-headers', { headers: args.headers });
          break;

        case 'browser_set_http_credentials':
          addLog('tool', `🔑 Setting HTTP credentials${args.clear ? ' (clearing)' : ` for: ${args.username}`}`);
          result = await electronAPI.invoke('browser-set-http-credentials', {
            username: args.username,
            password: args.password,
            clear: args.clear || false
          });
          break;

        case 'browser_set_geolocation':
          addLog('tool', `📍 Setting geolocation${args.clear ? ' (clearing)' : `: ${args.latitude}, ${args.longitude}`}`);
          result = await electronAPI.invoke('browser-set-geolocation', {
            latitude: args.latitude,
            longitude: args.longitude,
            accuracy: args.accuracy || 100,
            clear: args.clear || false
          });
          break;

        // ═══════════════════════════════════════════════════
        //  14. CONSOLE & DEBUGGING
        // ═══════════════════════════════════════════════════
        case 'browser_get_console':
          addLog('tool', `🔍 Getting console messages${args.level ? ` (${args.level})` : ''}`);
          result = await electronAPI.invoke('browser-get-console', { level: args.level || null });
          break;

        case 'browser_get_errors':
          addLog('tool', '🐛 Getting page JavaScript errors...');
          result = await electronAPI.invoke('browser-get-errors');
          break;

        // ═══════════════════════════════════════════════════
        //  15. TAB MANAGEMENT
        // ═══════════════════════════════════════════════════
        case 'browser_get_tabs':
          addLog('tool', '🗂️ Getting browser tabs...');
          result = await electronAPI.invoke('browser-get-tabs');
          break;

        case 'browser_switch_tab':
          addLog('tool', `🔀 Switching to tab: ${args.index}`);
          result = await electronAPI.invoke('browser-switch-tab', { index: args.index });
          break;

        case 'browser_new_tab':
          addLog('tool', `➕ Opening new tab${args.url ? `: ${args.url}` : ''}`);
          result = await electronAPI.invoke('browser-new-tab', { url: args.url });
          break;

        case 'browser_close_tab':
          addLog('tool', `🗑️ Closing tab${args.index !== undefined ? ` #${args.index}` : ''}`);
          result = await electronAPI.invoke('browser-close-tab', { index: args.index });
          break;

        // ═══════════════════════════════════════════════════
        //  16. CLOSE
        // ═══════════════════════════════════════════════════
        case 'browser_close':
          addLog('tool', '❌ Closing browser...');
          result = await electronAPI.invoke('browser-close');
          break;

        default:
          return { success: false, error: `Tool ${toolName} not handled by BrowserAutomationExecutor` };
      }

      // All browser-manager.js methods return structured JSON — pass through directly
      if (result && typeof result === 'object' && 'success' in result) {
        if (result.success) {
          addLog('success', `✅ ${result.result || toolName + ' completed'}`);
        } else {
          addLog('warning', `⚠️ ${result.error || toolName + ' failed'}${result.retrySuggestion ? ` | Hint: ${result.retrySuggestion}` : ''}`);
        }
        return result;
      }

      // Legacy fallback
      const normalized = String(result || '');
      return { success: true, result: normalized };

    } catch (error: any) {
      addLog('error', `💥 Browser tool crashed: ${toolName} — ${error.message}`);
      return {
        success: false,
        error: `${toolName} crashed: ${error.message}`,
        errorCode: 'IPC_TIMEOUT',
        errorCategory: 'transient',
        retryable: true,
        retrySuggestion: 'The browser may have disconnected. Try browser_navigate to reconnect.'
      };
    }
  }
};
