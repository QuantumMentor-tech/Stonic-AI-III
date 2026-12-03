/**
 * ═══════════════════════════════════════════════════
 *  BROWSER AUTOMATION TOOLS — 46 Total Tools
 * ═══════════════════════════════════════════════════
 *
 * Complete browser capability set — equivalent to Browser_agent Python system.
 * All capabilities: navigation, interaction, snapshot, upload (with file_chooser),
 * downloads, dialogs, cookies, storage, emulation, debugging, tabs, and more.
 */

import { ToolDefinition } from './types';

export const browserTools: ToolDefinition[] = [

  // ═══════════════════════════════════════════════════
  //  1. NAVIGATION (4 tools)
  // ═══════════════════════════════════════════════════
  {
    name: 'browser_navigate',
    description: 'Navigate to a URL in the controlled browser. Opens browser if not running. Auto-adds https:// if missing.',
    parameters: {
      type: 'OBJECT',
      properties: {
        url: { type: 'STRING', description: 'The URL to navigate to (e.g., https://youtube.com)' }
      },
      required: ['url']
    }
  },
  {
    name: 'browser_go_back',
    description: 'Go back to the previous page in browser history (like pressing the Back button).',
    parameters: {
      type: 'OBJECT',
      properties: {}
    }
  },
  {
    name: 'browser_go_forward',
    description: 'Go forward to the next page in browser history (like pressing the Forward button).',
    parameters: {
      type: 'OBJECT',
      properties: {}
    }
  },
  {
    name: 'browser_reload',
    description: 'Reload/refresh the current page.',
    parameters: {
      type: 'OBJECT',
      properties: {}
    }
  },

  // ═══════════════════════════════════════════════════
  //  2. SNAPSHOT & CONTENT (5 tools)
  // ═══════════════════════════════════════════════════
  {
    name: 'browser_snapshot',
    description: 'Capture accessibility snapshot of current page. Returns structured DOM with numbered element references. ALWAYS use this BEFORE clicking or typing to find the correct element ref numbers.',
    parameters: {
      type: 'OBJECT',
      properties: {
        includeScreenshot: {
          type: 'BOOLEAN',
          description: 'Whether to include a screenshot along with accessibility tree (optional, default: false)'
        }
      }
    }
  },
  {
    name: 'browser_screenshot',
    description: 'Take a visual screenshot of the current page or specific element for analysis.',
    parameters: {
      type: 'OBJECT',
      properties: {
        fullPage: { type: 'BOOLEAN', description: 'Capture full page including scrolled areas (default: false)' },
        selector: { type: 'STRING', description: 'CSS selector or ref number to capture a specific element only (optional)' }
      }
    }
  },
  {
    name: 'browser_extract_text',
    description: 'Extract readable text content from an element or the entire page.',
    parameters: {
      type: 'OBJECT',
      properties: {
        selector: { type: 'STRING', description: 'CSS selector or ref number for specific element, or omit to extract all visible text (max 50,000 chars)' }
      }
    }
  },
  {
    name: 'browser_get_html',
    description: 'Get the raw HTML source of an element or the entire page. Useful for scraping structured data.',
    parameters: {
      type: 'OBJECT',
      properties: {
        selector: { type: 'STRING', description: 'CSS selector or ref number for a specific element. Omit for full page HTML.' },
        maxChars: { type: 'NUMBER', description: 'Maximum characters to return (default: 100000)' }
      }
    }
  },
  {
    name: 'browser_query_selector',
    description: 'Find multiple elements matching a CSS selector. Returns list of elements with their text, value, href, id, class.',
    parameters: {
      type: 'OBJECT',
      properties: {
        selector: { type: 'STRING', description: 'CSS selector to match (e.g., "a.nav-link", "input[type=file]", ".product-title")' },
        limit: { type: 'NUMBER', description: 'Maximum number of elements to return (default: 20)' },
        maxTextChars: { type: 'NUMBER', description: 'Maximum text characters per element (default: 500)' }
      },
      required: ['selector']
    }
  },

  // ═══════════════════════════════════════════════════
  //  3. INTERACTIONS (8 tools)
  // ═══════════════════════════════════════════════════
  {
    name: 'browser_click',
    description: 'Click an element on the page. Supports double-click, right-click, and modifier keys (Shift, Ctrl, Alt).',
    parameters: {
      type: 'OBJECT',
      properties: {
        selector: { type: 'STRING', description: 'Ref number from snapshot (e.g., "5") or CSS selector (e.g., "button.submit")' },
        doubleClick: { type: 'BOOLEAN', description: 'Perform a double-click instead of single click (default: false)' },
        button: { type: 'STRING', description: 'Mouse button: "left" (default), "right", or "middle"' },
        modifiers: {
          type: 'ARRAY',
          description: 'Keyboard modifiers to hold during click: ["Shift"], ["Control"], ["Alt"], ["Meta"]',
          items: { type: 'STRING' }
        },
        delayMs: { type: 'NUMBER', description: 'Delay in milliseconds between mousedown and mouseup (default: 0)' }
      },
      required: ['selector']
    }
  },
  {
    name: 'browser_type',
    description: 'Type text into an input field. Supports human-like slow typing to avoid bot detection.',
    parameters: {
      type: 'OBJECT',
      properties: {
        selector: { type: 'STRING', description: 'Ref number or CSS selector for the input element' },
        text: { type: 'STRING', description: 'Text to type into the field' },
        clearFirst: { type: 'BOOLEAN', description: 'Clear existing text before typing (default: true). Set false to append.' },
        slowly: { type: 'BOOLEAN', description: 'Type character by character with 75ms delay (human-like) to avoid bot detection (default: false)' }
      },
      required: ['selector', 'text']
    }
  },
  {
    name: 'browser_fill_form',
    description: 'Fill multiple form fields in one call. More efficient than calling browser_type for each field separately.',
    parameters: {
      type: 'OBJECT',
      properties: {
        fields: {
          type: 'ARRAY',
          description: 'Array of form fields to fill',
          items: {
            type: 'OBJECT',
            properties: {
              selector: { type: 'STRING', description: 'Ref number or CSS selector for the input field' },
              text: { type: 'STRING', description: 'Text value to fill in' },
              clearFirst: { type: 'BOOLEAN', description: 'Clear field before typing (default: true)' }
            }
          }
        },
        timeoutMs: { type: 'NUMBER', description: 'Timeout per field in milliseconds (default: 8000)' }
      },
      required: ['fields']
    }
  },
  {
    name: 'browser_hover',
    description: 'Hover over an element to reveal dropdown menus, tooltips, or hidden content.',
    parameters: {
      type: 'OBJECT',
      properties: {
        selector: { type: 'STRING', description: 'Ref number or CSS selector for the element to hover over' }
      },
      required: ['selector']
    }
  },
  {
    name: 'browser_select',
    description: 'Select an option from a native HTML dropdown/select element.',
    parameters: {
      type: 'OBJECT',
      properties: {
        selector: { type: 'STRING', description: 'Ref number or CSS selector for the select element' },
        value: { type: 'STRING', description: 'Option value, label text, or index to select' }
      },
      required: ['selector', 'value']
    }
  },
  {
    name: 'browser_press_key',
    description: 'Press a keyboard key or key combination in the browser.',
    parameters: {
      type: 'OBJECT',
      properties: {
        key: { type: 'STRING', description: 'Key to press: Enter, Tab, Escape, Backspace, Delete, ArrowDown, ArrowUp, Home, End, PageDown, PageUp, F5, or combos like Control+a, Control+c, Control+v, Shift+Tab' }
      },
      required: ['key']
    }
  },
  {
    name: 'browser_scroll_into_view',
    description: 'Scroll the page to bring an element into the visible viewport. Use before clicking elements that may be off-screen.',
    parameters: {
      type: 'OBJECT',
      properties: {
        selector: { type: 'STRING', description: 'Ref number or CSS selector for the element to bring into view' }
      },
      required: ['selector']
    }
  },
  {
    name: 'browser_highlight',
    description: 'Visually highlight an element with a red outline for 2 seconds. Useful for debugging and confirming element location.',
    parameters: {
      type: 'OBJECT',
      properties: {
        selector: { type: 'STRING', description: 'Ref number or CSS selector for the element to highlight' }
      },
      required: ['selector']
    }
  },

  // ═══════════════════════════════════════════════════
  //  4. SCROLL (2 tools)
  // ═══════════════════════════════════════════════════
  {
    name: 'browser_scroll',
    description: 'Scroll the page in any direction.',
    parameters: {
      type: 'OBJECT',
      properties: {
        direction: {
          type: 'STRING',
          description: 'Scroll direction',
          enum: ['up', 'down', 'left', 'right', 'top', 'bottom']
        },
        amount: { type: 'NUMBER', description: 'Scroll amount in pixels (optional, default: 500). Ignored for "top" and "bottom".' }
      },
      required: ['direction']
    }
  },

  // ═══════════════════════════════════════════════════
  //  5. WAIT (1 tool — multi-condition)
  // ═══════════════════════════════════════════════════
  {
    name: 'browser_wait',
    description: 'Wait for various conditions: element visibility, text appearance/disappearance, URL change, page load state, custom JS condition, or a fixed time.',
    parameters: {
      type: 'OBJECT',
      properties: {
        selector: { type: 'STRING', description: 'CSS selector or ref to wait for' },
        state: { type: 'STRING', description: 'Element state to wait for', enum: ['visible', 'hidden', 'attached', 'detached'] },
        timeout: { type: 'NUMBER', description: 'Maximum wait time in milliseconds (default: 10000)' },
        timeMs: { type: 'NUMBER', description: 'Wait a fixed number of milliseconds (max 30000)' },
        text: { type: 'STRING', description: 'Wait until this text appears anywhere on the page' },
        textGone: { type: 'STRING', description: 'Wait until this text disappears from the page' },
        url: { type: 'STRING', description: 'Wait until page URL matches this pattern (string or regex)' },
        loadState: { type: 'STRING', description: 'Wait for page load state', enum: ['load', 'domcontentloaded', 'networkidle'] },
        jsFunction: { type: 'STRING', description: 'JavaScript expression to evaluate — waits until it returns truthy (e.g., "() => document.readyState === \'complete\'")' }
      }
    }
  },

  // ═══════════════════════════════════════════════════
  //  6. JAVASCRIPT (1 tool)
  // ═══════════════════════════════════════════════════
  {
    name: 'browser_execute_script',
    description: 'Execute custom JavaScript in the page context. For advanced operations. Result is returned (max 5000 chars).',
    parameters: {
      type: 'OBJECT',
      properties: {
        script: { type: 'STRING', description: 'JavaScript code or function to execute. Arrow functions work: "() => document.title". Return values are captured.' }
      },
      required: ['script']
    }
  },

  // ═══════════════════════════════════════════════════
  //  7. FILE UPLOAD (2 tools)
  // ═══════════════════════════════════════════════════
  {
    name: 'browser_upload_file',
    description: 'Upload file(s) from PC to a website. Works for YouTube, TikTok, WhatsApp, Google Drive, etc. CRITICAL RULES: (1) Always use the EXACT filename WITH extension — e.g. "final thumbnail.png" NOT "final thumbnail". Use fs_read on the folder first to get the exact filename. (2) For sites with hidden file inputs (YouTube, WhatsApp, TikTok): click the upload button FIRST, then IMMEDIATELY call this tool with NO selector — do NOT wait or take snapshot between click and this call. TWO methods: direct input targeting with selector, or file chooser intercept without selector.',
    parameters: {
      type: 'OBJECT',
      properties: {
        selector: { type: 'STRING', description: 'Ref number or CSS selector for file input element (optional — if not provided, waits for file chooser from a previous click)' },
        filePath: { type: 'STRING', description: 'Absolute path to a single file (e.g., C:\\Users\\Name\\Videos\\video.mp4)' },
        filePaths: {
          type: 'ARRAY',
          description: 'Absolute paths to multiple files for multi-file upload',
          items: { type: 'STRING' }
        },
        timeoutMs: { type: 'NUMBER', description: 'Timeout in milliseconds (default: 30000)' }
      }
    }
  },
  {
    name: 'browser_drag_drop',
    description: 'Drag an element and drop it on another element. For file drop zones, sortable lists, kanban boards, etc.',
    parameters: {
      type: 'OBJECT',
      properties: {
        sourceSelector: { type: 'STRING', description: 'Ref number or CSS selector for the element to drag' },
        targetSelector: { type: 'STRING', description: 'Ref number or CSS selector for the drop target' }
      },
      required: ['sourceSelector', 'targetSelector']
    }
  },

  // ═══════════════════════════════════════════════════
  //  8. DOWNLOADS (2 tools)
  // ═══════════════════════════════════════════════════
  {
    name: 'browser_wait_download',
    description: 'Wait for a file download to complete and save it. Call this AFTER triggering a download (e.g., after clicking a download button). File is saved to the downloads folder.',
    parameters: {
      type: 'OBJECT',
      properties: {
        timeoutMs: { type: 'NUMBER', description: 'Maximum wait time in milliseconds (default: 30000)' }
      }
    }
  },
  {
    name: 'browser_download_by_click',
    description: 'Click an element and simultaneously capture the file download. Combines click + download wait into one step.',
    parameters: {
      type: 'OBJECT',
      properties: {
        selector: { type: 'STRING', description: 'Ref number or CSS selector for the download button/link' },
        timeoutMs: { type: 'NUMBER', description: 'Maximum wait time in milliseconds (default: 30000)' }
      },
      required: ['selector']
    }
  },

  // ═══════════════════════════════════════════════════
  //  9. DIALOG HANDLING (1 tool)
  // ═══════════════════════════════════════════════════
  {
    name: 'browser_handle_dialog',
    description: 'Handle browser dialogs: alert(), confirm(), prompt(). Call this BEFORE the dialog-triggering action, or immediately after. Without this, dialogs block all further browser actions.',
    parameters: {
      type: 'OBJECT',
      properties: {
        accept: { type: 'BOOLEAN', description: 'true to accept/confirm the dialog, false to dismiss/cancel (default: true)' },
        promptText: { type: 'STRING', description: 'Text to enter in prompt() dialogs (optional)' },
        timeoutMs: { type: 'NUMBER', description: 'Maximum wait time for dialog to appear in milliseconds (default: 10000)' }
      }
    }
  },

  // ═══════════════════════════════════════════════════
  //  10. PDF EXPORT (1 tool)
  // ═══════════════════════════════════════════════════
  {
    name: 'browser_save_pdf',
    description: 'Save the current page as a PDF file. Note: only works reliably in headless browser mode.',
    parameters: {
      type: 'OBJECT',
      properties: {
        savePath: { type: 'STRING', description: 'Absolute path where to save the PDF (optional, defaults to downloads folder)' }
      }
    }
  },

  // ═══════════════════════════════════════════════════
  //  11. COOKIE MANAGEMENT (3 tools)
  // ═══════════════════════════════════════════════════
  {
    name: 'browser_get_cookies',
    description: 'Get all browser cookies for the current session. Useful for reading authentication cookies, session tokens, etc.',
    parameters: {
      type: 'OBJECT',
      properties: {}
    }
  },
  {
    name: 'browser_set_cookie',
    description: 'Set a cookie in the browser. Useful for injecting authentication tokens, session cookies, or test data.',
    parameters: {
      type: 'OBJECT',
      properties: {
        cookie: {
          type: 'OBJECT',
          description: 'Cookie object with name, value, and optionally: url, domain, path, expires (unix timestamp), httpOnly, secure, sameSite (Strict/Lax/None)',
          properties: {
            name: { type: 'STRING' },
            value: { type: 'STRING' },
            url: { type: 'STRING' },
            domain: { type: 'STRING' },
            path: { type: 'STRING' }
          }
        }
      },
      required: ['cookie']
    }
  },
  {
    name: 'browser_clear_cookies',
    description: 'Clear all browser cookies for the current context. Useful for logging out or starting a fresh session.',
    parameters: {
      type: 'OBJECT',
      properties: {}
    }
  },

  // ═══════════════════════════════════════════════════
  //  12. STORAGE MANAGEMENT (3 tools)
  // ═══════════════════════════════════════════════════
  {
    name: 'browser_get_storage',
    description: 'Read values from browser localStorage or sessionStorage. Useful for reading auth tokens, user preferences, cached data.',
    parameters: {
      type: 'OBJECT',
      properties: {
        kind: { type: 'STRING', description: 'Storage type: "local" (localStorage, default) or "session" (sessionStorage)', enum: ['local', 'session'] },
        key: { type: 'STRING', description: 'Specific key to read (optional, omit to get all keys)' }
      }
    }
  },
  {
    name: 'browser_set_storage',
    description: 'Write a value to browser localStorage or sessionStorage.',
    parameters: {
      type: 'OBJECT',
      properties: {
        key: { type: 'STRING', description: 'Storage key name' },
        value: { type: 'STRING', description: 'Value to store (will be stored as string)' },
        kind: { type: 'STRING', description: 'Storage type: "local" (default) or "session"', enum: ['local', 'session'] }
      },
      required: ['key', 'value']
    }
  },
  {
    name: 'browser_clear_storage',
    description: 'Clear all entries from localStorage or sessionStorage.',
    parameters: {
      type: 'OBJECT',
      properties: {
        kind: { type: 'STRING', description: 'Storage type to clear: "local" (default) or "session"', enum: ['local', 'session'] }
      }
    }
  },

  // ═══════════════════════════════════════════════════
  //  13. VIEWPORT & DEVICE EMULATION (7 tools)
  // ═══════════════════════════════════════════════════
  {
    name: 'browser_resize_viewport',
    description: 'Resize the browser viewport to specific dimensions. Useful for testing responsive layouts.',
    parameters: {
      type: 'OBJECT',
      properties: {
        width: { type: 'NUMBER', description: 'Viewport width in pixels' },
        height: { type: 'NUMBER', description: 'Viewport height in pixels' }
      },
      required: ['width', 'height']
    }
  },
  {
    name: 'browser_emulate_device',
    description: 'Emulate a mobile or tablet device by setting viewport and user agent. Available: "iPhone 12", "iPhone 14", "iPad Pro", "Samsung Galaxy S20", "Pixel 5", "Desktop 1280", "Desktop 1920".',
    parameters: {
      type: 'OBJECT',
      properties: {
        deviceName: { type: 'STRING', description: 'Device name to emulate. Options: "iPhone 12", "iPhone 14", "iPad Pro", "Samsung Galaxy S20", "Pixel 5", "Desktop 1280", "Desktop 1920"' }
      },
      required: ['deviceName']
    }
  },
  {
    name: 'browser_emulate_color_scheme',
    description: 'Emulate dark or light color scheme preference (prefers-color-scheme CSS media query).',
    parameters: {
      type: 'OBJECT',
      properties: {
        scheme: { type: 'STRING', description: 'Color scheme: "dark" or "light"', enum: ['dark', 'light'] }
      },
      required: ['scheme']
    }
  },
  {
    name: 'browser_set_offline',
    description: 'Toggle browser offline mode to simulate no internet connection.',
    parameters: {
      type: 'OBJECT',
      properties: {
        offline: { type: 'BOOLEAN', description: 'true to go offline, false to go back online (default: true)' }
      }
    }
  },
  {
    name: 'browser_set_extra_headers',
    description: 'Set custom HTTP headers that will be sent with every request. Useful for API keys, custom auth headers, language headers, etc.',
    parameters: {
      type: 'OBJECT',
      properties: {
        headers: {
          type: 'OBJECT',
          description: 'Headers as key-value pairs (e.g., {"Authorization": "Bearer token", "Accept-Language": "en-US"})'
        }
      },
      required: ['headers']
    }
  },
  {
    name: 'browser_set_http_credentials',
    description: 'Set HTTP Basic Authentication credentials for sites that require username/password via browser prompt.',
    parameters: {
      type: 'OBJECT',
      properties: {
        username: { type: 'STRING', description: 'HTTP Basic Auth username' },
        password: { type: 'STRING', description: 'HTTP Basic Auth password' },
        clear: { type: 'BOOLEAN', description: 'Set true to clear/remove credentials (default: false)' }
      }
    }
  },
  {
    name: 'browser_set_geolocation',
    description: 'Fake the browser GPS location. Useful for testing location-based features or accessing geo-restricted content.',
    parameters: {
      type: 'OBJECT',
      properties: {
        latitude: { type: 'NUMBER', description: 'Latitude (-90 to 90)' },
        longitude: { type: 'NUMBER', description: 'Longitude (-180 to 180)' },
        accuracy: { type: 'NUMBER', description: 'GPS accuracy in meters (default: 100)' },
        clear: { type: 'BOOLEAN', description: 'Set true to clear/remove fake location (default: false)' }
      }
    }
  },

  // ═══════════════════════════════════════════════════
  //  14. CONSOLE & DEBUGGING (2 tools)
  // ═══════════════════════════════════════════════════
  {
    name: 'browser_get_console',
    description: 'Read browser console messages (console.log, console.warn, console.error, etc.). Useful for debugging JavaScript issues or reading app output.',
    parameters: {
      type: 'OBJECT',
      properties: {
        level: {
          type: 'STRING',
          description: 'Filter by level: "log", "warning", "error", "info" (optional, returns all if omitted)',
          enum: ['log', 'warning', 'error', 'info', 'debug']
        }
      }
    }
  },
  {
    name: 'browser_get_errors',
    description: 'Get JavaScript errors that occurred on the page (uncaught exceptions, network errors, etc.). Useful for debugging broken pages.',
    parameters: {
      type: 'OBJECT',
      properties: {}
    }
  },

  // ═══════════════════════════════════════════════════
  //  15. TAB MANAGEMENT (4 tools)
  // ═══════════════════════════════════════════════════
  {
    name: 'browser_get_tabs',
    description: 'List all open browser tabs with their index, title, URL and which tab is currently active.',
    parameters: {
      type: 'OBJECT',
      properties: {}
    }
  },
  {
    name: 'browser_switch_tab',
    description: 'Switch to a different browser tab by its index number.',
    parameters: {
      type: 'OBJECT',
      properties: {
        index: { type: 'NUMBER', description: 'Tab index number (0-based, from browser_get_tabs)' }
      },
      required: ['index']
    }
  },
  {
    name: 'browser_new_tab',
    description: 'Open a new browser tab, optionally navigating to a URL.',
    parameters: {
      type: 'OBJECT',
      properties: {
        url: { type: 'STRING', description: 'URL to open in the new tab (optional, opens blank tab if omitted)' }
      }
    }
  },
  {
    name: 'browser_close_tab',
    description: 'Close a browser tab by index. Cannot close the last remaining tab.',
    parameters: {
      type: 'OBJECT',
      properties: {
        index: { type: 'NUMBER', description: 'Tab index to close (from browser_get_tabs). Omit to close current tab.' }
      }
    }
  },

  // ═══════════════════════════════════════════════════
  //  16. CLOSE (1 tool)
  // ═══════════════════════════════════════════════════
  {
    name: 'browser_close',
    description: 'Close the browser window and cleanup all resources.',
    parameters: {
      type: 'OBJECT',
      properties: {}
    }
  }
];
