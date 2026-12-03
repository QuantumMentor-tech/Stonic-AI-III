import { ToolDefinition } from './types';

export const parentSupervisorTools: ToolDefinition[] = [
  {
    name: 'parent_delegate_task',
    description: 'Parent supervisor tool. Launch a child background worker for a complex external task. Use this only in agentic voice mode when a child worker must perform real actions.',
    parameters: {
      type: 'OBJECT',
      properties: {
        task: {
          type: 'STRING',
          description: 'Clear, self-contained task for the child worker. Include all required context, URLs, file paths, constraints, and expected output.',
        },
        context: {
          type: 'STRING',
          description: 'Optional extra parent guidance for the child worker.',
        },
        priority: {
          type: 'STRING',
          enum: ['normal', 'urgent'],
          description: 'Supervisor priority. Default: normal.',
        },
      },
      required: ['task'],
    },
  },
  {
    name: 'parent_list_tasks',
    description: 'Parent supervisor tool. List all active child background workers with their current status, summary, and latest progress.',
    parameters: {
      type: 'OBJECT',
      properties: {},
    },
  },
  {
    name: 'parent_inspect_task',
    description: 'Parent supervisor tool. Inspect one active child worker by run ID and return a compact monitor view.',
    parameters: {
      type: 'OBJECT',
      properties: {
        run_id: {
          type: 'STRING',
          description: 'The active child run ID to inspect.',
        },
      },
      required: ['run_id'],
    },
  },
  {
    name: 'parent_stop_task',
    description: 'Parent supervisor tool. Stop a specific active child worker. If run_id is omitted, stop the latest active child task.',
    parameters: {
      type: 'OBJECT',
      properties: {
        run_id: {
          type: 'STRING',
          description: 'Optional active child run ID to stop. If omitted, the latest active child task is stopped.',
        },
      },
    },
  },
  {
    name: 'parent_restart_task',
    description: 'Parent supervisor tool. Stop an active child worker and relaunch the same original task with appended parent correction context.',
    parameters: {
      type: 'OBJECT',
      properties: {
        run_id: {
          type: 'STRING',
          description: 'The active child run ID to restart.',
        },
        correction_context: {
          type: 'STRING',
          description: 'New parent guidance explaining what was wrong and how the child should refocus.',
        },
        priority: {
          type: 'STRING',
          enum: ['normal', 'urgent'],
          description: 'Supervisor priority for the replacement run. Default: normal.',
        },
      },
      required: ['run_id', 'correction_context'],
    },
  },
];

export const orchestrationTools: ToolDefinition[] = [
  ...parentSupervisorTools,
  {
    name: 'query_user_profile',
    description: 'Read the durable user profile stored in USER.md. Use this for the user\'s identity, preferences, habits, relationships, ongoing projects, and other personal context that should stay organized in one profile file.',
    parameters: {
      type: 'OBJECT',
      properties: {
        section: {
          type: 'STRING',
          description: 'Optional section to read: "full" (default), "identity", "notes", or "context".',
          enum: ['full', 'identity', 'notes', 'context'],
        },
      },
    },
  },
  {
    name: 'update_user_profile',
    description: 'Update the durable user profile stored in USER.md. Use this FIRST for personal profile details, preferences, deep context, projects, and other stable user information before optionally saving a compact fact to MEMORY.md.',
    parameters: {
      type: 'OBJECT',
      properties: {
        name: {
          type: 'STRING',
          description: 'Optional replacement for the Name field.',
        },
        preferredLanguage: {
          type: 'STRING',
          description: 'Optional replacement for the Preferred Language field.',
        },
        timezone: {
          type: 'STRING',
          description: 'Optional replacement for the Timezone field.',
        },
        notes: {
          type: 'STRING',
          description: 'Optional replacement for the Notes field.',
        },
        contextEntry: {
          type: 'STRING',
          description: 'Optional single bullet point to append under the Context section.',
        },
        contextEntries: {
          type: 'ARRAY',
          description: 'Optional list of bullet points to append under the Context section.',
          items: { type: 'STRING' },
        },
        replaceContext: {
          type: 'STRING',
          description: 'Optional full replacement text for the Context section. Use this when you need to rewrite the entire context block instead of appending bullets.',
        },
      },
    },
  },
  {
    name: 'store_memory',
    description: 'Save a new fact or important information about the user to long-term memory.',
    parameters: {
      type: 'OBJECT',
      properties: {
        content: {
          type: 'STRING',
          description: 'The fact or information to remember (e.g., "The user loves black coffee").',
        },
        category: {
          type: 'STRING',
          description: 'Optional category (e.g., "preference", "fact", "personal").',
        },
      },
      required: ['content'],
    },
  },
  {
    name: 'query_memory',
    description: 'Retrieve stored facts and information about the user from long-term memory. Use this before asking the user for info you might already have stored.',
    parameters: {
      type: 'OBJECT',
      properties: {
        topic: {
          type: 'STRING',
          description: 'Optional topic to filter memories (e.g., "preferences", "work", "personal"). If omitted, returns all memories.',
        },
      },
    },
  },
  {
    name: 'query_recent_chat',
    description: 'Retrieve recent visible messages from the current selected chat session. Use this for "what were we just talking about?" or recent-context recall before checking long-term memory. Returns a token-bounded slice instead of the full chat.',
    parameters: {
      type: 'OBJECT',
      properties: {
        limit: {
          type: 'NUMBER',
          description: 'Optional number of recent visible messages to return. The tool enforces a minimum of 10 and a maximum of 20, plus an overall 8000-token cap.',
        },
      },
    },
  },
  {
    name: 'ask_user',
    description: 'Pause execution and ask the user a question. Use when explicit permission, clarification, or missing information is required.',
    parameters: {
      type: 'OBJECT',
      properties: {
        question: {
          type: 'STRING',
          description: 'Clear, specific question to ask the user.',
        },
      },
      required: ['question'],
    },
  },
  {
    name: 'load_skill',
    description: 'Load the full step-by-step instructions for a named Skill. Call this when the user requests a task that matches one of the available skills.',
    parameters: {
      type: 'OBJECT',
      properties: {
        skill_name: {
          type: 'STRING',
          description: 'The exact name of the skill to load (as shown in the skills list).',
        },
      },
      required: ['skill_name'],
    },
  },
];

export const sessionTools: ToolDefinition[] = [
  {
    name: 'end_session',
    description: 'End your own live AI session and go to sleep. The assistant stops listening and the voice connection is closed. Use this ONLY when the user explicitly asks YOU (the AI assistant itself) to sleep, shut down, go offline, or end the conversation — for example: "so jao", "band ho jao", "good night", "turn yourself off", "go to sleep". Do NOT use this if the user asks to turn off something else like a light, computer, app, or any external device.',
    parameters: {
      type: 'OBJECT',
      properties: {},
    },
  },
];

export const dashboardTools: ToolDefinition[] = [
  {
    name: 'print_news',
    description: 'Display news headlines on the user\'s dashboard News Intel section. Use this after searching the web for news. Provide structured headline objects with title and description. The news will appear live on the left sidebar of the application.',
    parameters: {
      type: 'OBJECT',
      properties: {
        headlines: {
          type: 'ARRAY',
          description: 'Array of news headline objects to display on the dashboard.',
          items: {
            type: 'OBJECT',
            properties: {
              title: {
                type: 'STRING',
                description: 'Short headline title (e.g., "Pakistan Economy Update").',
              },
              description: {
                type: 'STRING',
                description: 'Brief 1-2 sentence description of the news story.',
              },
            },
            required: ['title', 'description'],
          },
        },
      },
      required: ['headlines'],
    },
  },
];

export const notesTasksTools: ToolDefinition[] = [
  {
    name: 'manage_notes',
    description: `Manage the user's notes: list, read, create (one or many), update, or delete (one or many).

SMART READING STRATEGY — follow this order:
1. First call with action="list" to see all note titles, IDs, and dates (lightweight, no content).
2. Then call with action="read" and the specific id(s)/title(s) that are relevant to the user's request.
3. Only use action="read_all" if the user explicitly asks to read ALL notes or summarize everything.

BULK SUPPORT: Use the "notes" array to create multiple notes in one call. Use "ids" array to delete multiple notes at once.`,
    parameters: {
      type: 'OBJECT',
      properties: {
        action: {
          type: 'STRING',
          enum: ['list', 'read', 'read_all', 'create', 'update', 'delete'],
          description: 'list=lightweight index (titles+IDs only, no content) | read=fetch specific note(s) content | read_all=fetch ALL notes content (only when user explicitly asks) | create=add note(s) | update=edit a note | delete=remove note(s)',
        },
        // Single-note fields
        id: {
          type: 'STRING',
          description: 'Single note ID. Use for read, update, or delete of one note when you already have the ID.',
        },
        title: {
          type: 'STRING',
          description: 'Single note title. Used to find a note by name for read, update, or delete. Also the title when creating one note.',
        },
        content: {
          type: 'STRING',
          description: 'Note body text for single create or update.',
        },
        // Multi-note fields
        ids: {
          type: 'ARRAY',
          description: 'Array of note IDs. Use for bulk read or bulk delete (e.g. ["id1","id2"]).',
          items: { type: 'STRING' },
        },
        notes: {
          type: 'ARRAY',
          description: 'Array of note objects for bulk create. Each object must have "title" and optionally "content".',
          items: {
            type: 'OBJECT',
            properties: {
              title: { type: 'STRING', description: 'Note title.' },
              content: { type: 'STRING', description: 'Note body text.' },
            },
          },
        },
      },
      required: ['action'],
    },
  },
  {
    name: 'manage_tasks',
    description: `Manage the user's task list: list, add (one or many), complete, mark incomplete, or delete (one or many).

BULK SUPPORT: Use the "tasks" array to add multiple tasks in one call. Use "ids" array to complete/delete multiple tasks at once. You can also match by text snippets using "texts" array.`,
    parameters: {
      type: 'OBJECT',
      properties: {
        action: {
          type: 'STRING',
          enum: ['list', 'add', 'complete', 'incomplete', 'delete'],
          description: 'list=show all tasks with status | add=create task(s) | complete=mark done | incomplete=mark undone | delete=remove task(s)',
        },
        // Single-task fields
        text: {
          type: 'STRING',
          description: 'Task description for adding one task, or keyword to find a task for complete/incomplete/delete.',
        },
        id: {
          type: 'STRING',
          description: 'Single task ID for direct lookup (from a previous list call).',
        },
        priority: {
          type: 'STRING',
          enum: ['low', 'medium', 'high'],
          description: 'Priority for a single new task. Default: medium.',
        },
        category: {
          type: 'STRING',
          description: 'Category for a single new task (Work, Personal, Meeting, Finance). Default: Personal.',
        },
        // Multi-task fields
        tasks: {
          type: 'ARRAY',
          description: 'Array of task objects for bulk add. Each must have "text", optionally "priority" and "category".',
          items: {
            type: 'OBJECT',
            properties: {
              text: { type: 'STRING', description: 'Task description.' },
              priority: { type: 'STRING', description: 'low | medium | high' },
              category: { type: 'STRING', description: 'Work | Personal | Meeting | Finance' },
            },
          },
        },
        ids: {
          type: 'ARRAY',
          description: 'Array of task IDs for bulk complete, incomplete, or delete.',
          items: { type: 'STRING' },
        },
        texts: {
          type: 'ARRAY',
          description: 'Array of text keywords to find tasks by name for bulk complete, incomplete, or delete.',
          items: { type: 'STRING' },
        },
      },
      required: ['action'],
    },
  },
];

export const communicationTools: ToolDefinition[] = [
  {
    name: 'send_whatsapp',
    description: 'Send a WhatsApp message to a contact using WhatsApp Desktop. Opens WhatsApp, searches the contact by name, and sends the message. Use the full exact contact name as it appears in WhatsApp for best results.',
    parameters: {
      type: 'OBJECT',
      properties: {
        contactName: {
          type: 'STRING',
          description: 'Full name of the WhatsApp contact as it appears in the chat list.',
        },
        message: {
          type: 'STRING',
          description: 'The message text to send.',
        },
      },
      required: ['contactName', 'message'],
    },
  },
];

export const legacyOrchestrationAliasTools: ToolDefinition[] = [
  {
    name: 'delegate_task',
    description: 'Legacy parent supervisor alias for parent_delegate_task. Kept only for backward compatibility.',
    parameters: {
      type: 'OBJECT',
      properties: {
        task: {
          type: 'STRING',
          description: 'Clear, self-contained task for the child worker.',
        },
        context: {
          type: 'STRING',
          description: 'Optional extra parent guidance for the child worker.',
        },
        priority: {
          type: 'STRING',
          enum: ['normal', 'urgent'],
          description: 'Supervisor priority. Default: normal.',
        },
      },
      required: ['task'],
    },
  },
  {
    name: 'stop_chatbot',
    description: 'Legacy parent supervisor alias for parent_stop_task. Kept only for backward compatibility.',
    parameters: {
      type: 'OBJECT',
      properties: {
        run_id: {
          type: 'STRING',
          description: 'Optional active child run ID to stop.',
        },
      },
    },
  },
];
