import type { ToolDefinition } from "./types";

function fn(name: string, description: string, properties: Record<string, any>, required: string[] = []): ToolDefinition {
  return {
    type: "function",
    function: {
      name,
      description,
      parameters: {
        type: "object",
        properties,
        ...(required.length ? { required } : {})
      }
    }
  };
}

export function getBrowserToolDefinitions(): ToolDefinition[] {
  return [
    fn("navigate", "Navigate to a URL in the browser. Automatically adds https:// if not provided.", {
      url: { type: "string", description: "The URL to navigate to" },
      timeout_ms: { type: "integer", description: "Timeout in milliseconds (default: 30000)", default: 30000 }
    }, ["url"]),
    fn("go_back", "Go back in browser history (like pressing the Back button).", {}),
    fn("go_forward", "Go forward in browser history.", {}),
    fn("reload", "Reload the current page.", {}),
    fn("click", "Click on an element identified by ref (from snapshot, e.g. 'e5') or CSS selector.", {
      ref: { type: "string", description: "Element ref from snapshot (e.g. 'e5')" },
      selector: { type: "string", description: "CSS selector (alternative to ref)" },
      double_click: { type: "boolean", description: "Double click", default: false },
      button: { type: "string", enum: ["left", "right", "middle"], default: "left" }
    }),
    fn("type_text", "Type text into an input field. Use ref from snapshot or selector. Set submit=true to press Enter after typing.", {
      text: { type: "string", description: "Text to type" },
      ref: { type: "string", description: "Element ref from snapshot" },
      selector: { type: "string", description: "CSS selector" },
      submit: { type: "boolean", description: "Press Enter after typing", default: false },
      slowly: { type: "boolean", description: "Type with human-like delay", default: false }
    }, ["text"]),
    fn("press_key", "Press a keyboard key. Examples: Enter, Tab, Escape, ArrowDown, Control+a, Shift+Enter", {
      key: { type: "string", description: "Key to press" }
    }, ["key"]),
    fn("hover", "Hover over an element.", {
      ref: { type: "string", description: "Element ref from snapshot" },
      selector: { type: "string", description: "CSS selector" }
    }),
    fn("drag", "Drag an element from start to end position.", {
      start_ref: { type: "string", description: "Start element ref" },
      end_ref: { type: "string", description: "End element ref" },
      start_selector: { type: "string", description: "Start CSS selector" },
      end_selector: { type: "string", description: "End CSS selector" }
    }),
    fn("select_option", "Select option(s) from a dropdown/select element.", {
      values: { type: "array", items: { type: "string" }, description: "Values to select" },
      ref: { type: "string", description: "Element ref" },
      selector: { type: "string", description: "CSS selector" }
    }, ["values"]),
    fn("fill_form", "Fill multiple form fields at once. Each field needs ref, value, and optional type (text/checkbox/radio).", {
      fields: {
        type: "array",
        items: {
          type: "object",
          properties: {
            ref: { type: "string" },
            value: { type: "string" },
            type: { type: "string", enum: ["text", "checkbox", "radio"], default: "text" }
          },
          required: ["ref", "value"]
        }
      }
    }, ["fields"]),
    fn("scroll_page", "Scroll the page in a direction.", {
      direction: { type: "string", enum: ["up", "down", "left", "right", "top", "bottom"], default: "down" },
      amount: { type: "integer", description: "Pixels to scroll (default 500)", default: 500 }
    }),
    fn("scroll_into_view", "Scroll a specific element into view.", {
      ref: { type: "string" },
      selector: { type: "string" }
    }),
    fn("wait_for", "Wait for various conditions: specific time, text visible/hidden, selector, URL, load state, or JS function returning truthy.", {
      time_ms: { type: "integer", description: "Wait fixed milliseconds (max 30000)" },
      text: { type: "string", description: "Wait until text is visible" },
      text_gone: { type: "string", description: "Wait until text disappears" },
      selector: { type: "string", description: "Wait until selector is visible" },
      url: { type: "string", description: "Wait until URL matches" },
      load_state: { type: "string", enum: ["load", "domcontentloaded", "networkidle"] },
      timeout_ms: { type: "integer", default: 20000 }
    }),
    fn("snapshot", "Take an ARIA snapshot of the page and show element refs (e1, e2...) for interaction.", {
      interactive_only: { type: "boolean", description: "Only show interactive elements", default: false },
      compact: { type: "boolean", description: "Remove empty structural elements", default: true },
      selector: { type: "string", description: "Focus on a specific CSS selector" }
    }),
    fn("screenshot", "Take a screenshot of the current page.", {
      full_page: { type: "boolean", description: "Capture full page (not just viewport)", default: false },
      selector: { type: "string", description: "Capture specific element only" }
    }),
    fn("get_page_text", "Get the text content of the current page (like reading it).", {
      max_chars: { type: "integer", default: 50000 }
    }),
    fn("query_selector", "Find elements matching a CSS selector and get their details.", {
      selector: { type: "string", description: "CSS selector to query" },
      limit: { type: "integer", default: 20 }
    }, ["selector"]),
    fn("open_tab", "Open a new browser tab, optionally with a URL.", {
      url: { type: "string", default: "about:blank" }
    }),
    fn("close_tab", "Close a browser tab. Close current tab if no index specified.", {
      index: { type: "integer", description: "Tab index to close" }
    }),
    fn("list_tabs", "List all open browser tabs with their URLs and titles.", {}),
    fn("focus_tab", "Switch to a specific tab by index.", {
      index: { type: "integer", description: "Tab index to focus" }
    }, ["index"]),
    fn("evaluate_js", "Execute JavaScript code in the browser page. Use for advanced operations not covered by other tools.", {
      js_code: { type: "string", description: "JavaScript code to execute (as a function expression)" },
      ref: { type: "string", description: "If provided, execute JS on this element" }
    }, ["js_code"]),
    fn("download_by_click", "Click an element to trigger a download and save the file.", {
      ref: { type: "string" },
      selector: { type: "string" }
    }),
    fn("upload_files", "Upload files to a file input element.", {
      file_paths: { type: "array", items: { type: "string" }, description: "Absolute file paths to upload" },
      ref: { type: "string" },
      selector: { type: "string" }
    }, ["file_paths"]),
    fn("handle_dialog", "Handle browser dialog (alert/confirm/prompt). Call BEFORE the action that triggers the dialog.", {
      accept: { type: "boolean", description: "Accept or dismiss the dialog", default: true },
      prompt_text: { type: "string", description: "Text for prompt dialog" }
    }),
    fn("save_as_pdf", "Save the current page as a PDF file.", {
      path: { type: "string", description: "Custom save path (optional)" }
    }),
    fn("get_cookies", "Get all browser cookies for the current context.", {}),
    fn("set_cookie", "Set a browser cookie.", {
      cookie: {
        type: "object",
        properties: {
          name: { type: "string" },
          value: { type: "string" },
          url: { type: "string" },
          domain: { type: "string" },
          path: { type: "string" }
        },
        required: ["name", "value"]
      }
    }, ["cookie"]),
    fn("get_storage", "Get localStorage or sessionStorage data.", {
      kind: { type: "string", enum: ["local", "session"], default: "local" },
      key: { type: "string", description: "Specific key to get (gets all if not provided)" }
    }),
    fn("set_storage", "Set a value in localStorage or sessionStorage.", {
      key: { type: "string" },
      value: { type: "string" },
      kind: { type: "string", enum: ["local", "session"], default: "local" }
    }, ["key", "value"]),
    fn("resize_viewport", "Resize the browser viewport.", {
      width: { type: "integer" },
      height: { type: "integer" }
    }, ["width", "height"]),
    fn("emulate_color_scheme", "Set color scheme to dark or light mode.", {
      scheme: { type: "string", enum: ["dark", "light", "no-preference"] }
    }, ["scheme"]),
    fn("set_offline", "Toggle browser offline mode.", {
      offline: { type: "boolean", default: true }
    }),
    fn("set_extra_headers", "Set custom HTTP headers for all requests.", {
      headers: { type: "object", description: "Header name-value pairs" }
    }, ["headers"]),
    fn("set_geolocation", "Set browser geolocation. Use clear=true to reset.", {
      latitude: { type: "number" },
      longitude: { type: "number" },
      accuracy: { type: "number", default: 100 },
      clear: { type: "boolean", default: false }
    }),
    fn("get_console_messages", "Get browser console messages. Optionally filter by level (log, warning, error).", {
      level: { type: "string", enum: ["log", "warning", "error", "info"] }
    })
  ];
}

export function getDesktopToolDefinitions(): ToolDefinition[] {
  return [
    fn("run_terminal_command", "Execute a terminal / CMD command on the underlying OS. Use only when asked to interact with the OS or PC.", {
      command: { type: "string", description: "The bash/cmd command to execute" },
      timeout_sec: { type: "integer", description: "Timeout in seconds", default: 30 },
      cwd: { type: "string", description: "Optional working directory path" }
    }, ["command"]),
    fn("read_file", "Read the contents of a file from the OS filesystem.", {
      path: { type: "string", description: "Absolute or relative path to the file" }
    }, ["path"]),
    fn("write_file", "Write or append content to a file on the OS filesystem.", {
      path: { type: "string", description: "Path to the file" },
      content: { type: "string", description: "Content to write" },
      mode: { type: "string", enum: ["w", "a"], description: "w for overwrite, a for append", default: "w" }
    }, ["path", "content"]),
    fn("list_directory", "List all files and folders in a specific directory on the OS.", {
      path: { type: "string", description: "Path to the directory (default: current directory)", default: "." }
    }),
    fn("pyautogui_control", "Control native OS mouse and keyboard globally using the desktop automation adapter.", {
      command: { type: "string", enum: ["move", "click", "drag", "type", "press", "hotkey", "scroll"], description: "The action to perform" },
      x: { type: "integer", description: "Screen X coordinate (for move, click, drag)" },
      y: { type: "integer", description: "Screen Y coordinate (for move, click, drag) or scroll amount (+up, -down)" },
      button: { type: "string", enum: ["left", "right", "middle"], default: "left" },
      clicks: { type: "integer", default: 1 },
      text: { type: "string", description: "Text to type (for 'type' command)" },
      keys: { type: "array", items: { type: "string" }, description: "Array of keys for 'press' or 'hotkey' (e.g. ['ctrl', 'c'])" }
    }, ["command"])
  ];
}

export function getAllToolDefinitions(): ToolDefinition[] {
  return [...getBrowserToolDefinitions(), ...getDesktopToolDefinitions()];
}
