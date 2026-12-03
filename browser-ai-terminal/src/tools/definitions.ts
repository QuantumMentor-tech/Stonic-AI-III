/**
 * Browser Tool Definitions for Gemini Function Calling
 * Production-grade tool declarations with detailed descriptions
 */

import { Type } from '@google/genai';
import type { FunctionDeclaration } from '@google/genai';

export const browserToolDeclarations: FunctionDeclaration[] = [
  // ─── Core Navigation ───────────────────────────────────────────────────
  {
    name: 'navigate',
    description: 'Navigate browser to a URL. Use this to open any website. After navigating, always take a snapshot to see the page elements.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        url: {
          type: Type.STRING,
          description: 'The URL to navigate to (e.g., https://google.com)',
        },
      },
      required: ['url'],
    },
  },
  {
    name: 'go_back',
    description: 'Go back to the previous page in browser history.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
      required: [],
    },
  },
  {
    name: 'go_forward',
    description: 'Go forward to the next page in browser history.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
      required: [],
    },
  },
  {
    name: 'get_url',
    description: 'Get the current page URL and title.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
      required: [],
    },
  },

  // ─── Page Understanding ─────────────────────────────────────────────────
  {
    name: 'snapshot',
    description: 'Take an Accessibility Tree snapshot of the current page. Returns numbered interactive elements like [1], [2], [3] with their role and name. ALWAYS call this before clicking, typing, or interacting with any element. Element numbers are used as references for other tools.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
      required: [],
    },
  },
  {
    name: 'screenshot',
    description: 'Take a visual screenshot of the current page. Use when you need to visually see the page layout.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        fullPage: {
          type: Type.BOOLEAN,
          description: 'Capture full page or just visible viewport (default: false)',
        },
      },
      required: [],
    },
  },
  {
    name: 'extract',
    description: 'Extract text content from the page or a specific element. Use to read text content, articles, search results etc.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        ref: {
          type: Type.STRING,
          description: 'Optional: Element reference number to extract from (e.g., "5"). If not provided, extracts main page content.',
        },
      },
      required: [],
    },
  },

  // ─── Element Interaction ────────────────────────────────────────────────
  {
    name: 'click',
    description: 'Click on an element using its reference number from the last snapshot. Numbers like 1, 2, 3 etc.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        ref: {
          type: Type.STRING,
          description: 'Element reference number from snapshot (e.g., "1", "5", "12")',
        },
      },
      required: ['ref'],
    },
  },
  {
    name: 'type',
    description: 'Type text into an input field using its reference number from snapshot. Can also press Enter after typing.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        ref: {
          type: Type.STRING,
          description: 'Element reference number from snapshot (e.g., "3", "7")',
        },
        text: {
          type: Type.STRING,
          description: 'Text to type into the element',
        },
        pressEnter: {
          type: Type.BOOLEAN,
          description: 'Whether to press Enter after typing (default: false)',
        },
      },
      required: ['ref', 'text'],
    },
  },
  {
    name: 'hover',
    description: 'Hover the mouse over an element. Useful for revealing dropdown menus or tooltips.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        ref: {
          type: Type.STRING,
          description: 'Element reference number from snapshot',
        },
      },
      required: ['ref'],
    },
  },
  {
    name: 'select_option',
    description: 'Select an option from a dropdown/select element.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        ref: {
          type: Type.STRING,
          description: 'Reference number of the select/dropdown element',
        },
        value: {
          type: Type.STRING,
          description: 'The visible label text of the option to select',
        },
      },
      required: ['ref', 'value'],
    },
  },

  // ─── Keyboard ───────────────────────────────────────────────────────────
  {
    name: 'press_key',
    description: 'Press a keyboard key. Useful for Enter, Tab, Escape, arrow keys, etc.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        key: {
          type: Type.STRING,
          description: 'Key to press: Enter, Tab, Escape, Backspace, Delete, Space, ArrowUp, ArrowDown, ArrowLeft, ArrowRight, Home, End, PageUp, PageDown, or any character',
        },
      },
      required: ['key'],
    },
  },

  // ─── Scrolling ──────────────────────────────────────────────────────────
  {
    name: 'scroll',
    description: 'Scroll the page up or down. Use when elements are not visible in current viewport.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        direction: {
          type: Type.STRING,
          description: 'Direction to scroll: "up" or "down"',
        },
        amount: {
          type: Type.NUMBER,
          description: 'Pixels to scroll (default: 500)',
        },
      },
      required: ['direction'],
    },
  },

  // ─── Tab Management ─────────────────────────────────────────────────────
  {
    name: 'new_tab',
    description: 'Open a new browser tab. Optionally navigate to a URL.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        url: {
          type: Type.STRING,
          description: 'Optional URL to open in the new tab',
        },
      },
      required: [],
    },
  },
  {
    name: 'switch_tab',
    description: 'Switch to a different browser tab by its ID number.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        tabId: {
          type: Type.NUMBER,
          description: 'Tab ID to switch to (get IDs from list_tabs)',
        },
      },
      required: ['tabId'],
    },
  },
  {
    name: 'close_tab',
    description: 'Close a browser tab. If no tabId provided, closes the active tab.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        tabId: {
          type: Type.NUMBER,
          description: 'Optional: Tab ID to close. Defaults to active tab.',
        },
      },
      required: [],
    },
  },
  {
    name: 'list_tabs',
    description: 'List all open browser tabs with their IDs, titles, and URLs.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
      required: [],
    },
  },

  // ─── Waiting ────────────────────────────────────────────────────────────
  {
    name: 'wait',
    description: 'Wait for a specified time. Use when page needs time to load or process.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        ms: {
          type: Type.NUMBER,
          description: 'Milliseconds to wait (100-15000)',
        },
      },
      required: ['ms'],
    },
  },
  {
    name: 'wait_for_element',
    description: 'Wait for a specific text to appear on the page. Useful for waiting for dynamic content to load.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        text: {
          type: Type.STRING,
          description: 'Text to wait for on the page',
        },
        timeout: {
          type: Type.NUMBER,
          description: 'Maximum wait time in milliseconds (default: 10000)',
        },
      },
      required: ['text'],
    },
  },
];
