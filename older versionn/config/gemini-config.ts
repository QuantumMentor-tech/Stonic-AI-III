export const tools = [
  { googleSearch: {} },
  {
    functionDeclarations: [
      {
        name: 'execute_shell_command',
        description: 'Executes a PowerShell or Shell command on the user\'s computer. Use this for system settings, volume, brightness, or advanced tasks like creating Excel files via scripts.',
        parameters: {
          type: 'OBJECT' as any,
          properties: {
            command: { type: 'STRING' as any, description: 'The shell command to execute.' }
          },
          required: ['command']
        }
      },
      {
        name: 'manage_files',
        description: 'Manage files and folders (create, read, list, delete).',
        parameters: {
          type: 'OBJECT' as any,
          properties: {
            operation: { type: 'STRING' as any, enum: ['read-dir', 'create-dir', 'write-file', 'read-file', 'delete', 'exists'] },
            path: { type: 'STRING' as any, description: 'The absolute path to the file or folder.' },
            content: { type: 'STRING' as any, description: 'Content to write (for write-file only).' }
          },
          required: ['operation', 'path']
        }
      },
      {
        name: 'open_item',
        description: 'Opens an application, file, or URL on the user\'s computer.',
        parameters: {
          type: 'OBJECT' as any,
          properties: {
            target: { type: 'STRING' as any, description: 'The path to the file/app or the URL to open.' }
          },
          required: ['target']
        }
      },
      {
        name: 'render_diagram',
        description: 'Renders a professional, visually rich diagram using React Flow. Use this to create flowcharts, mind maps, org charts, architecture diagrams, and process flows. Provide nodes and edges as JSON.',
        parameters: {
          type: 'OBJECT' as any,
          properties: {
            title: {
              type: 'STRING' as any,
              description: 'A short title for the diagram (e.g., "System Architecture", "User Flow").'
            },
            type: {
              type: 'STRING' as any,
              enum: ['flowchart', 'mindmap', 'orgchart', 'architecture', 'process', 'network'],
              description: 'The type of diagram.'
            },
            nodes: {
              type: 'ARRAY' as any,
              description: 'Array of node objects. Each node: { id: string, label: string, type?: "default"|"input"|"output"|"group", style?: "primary"|"success"|"warning"|"danger"|"info"|"muted" }',
              items: {
                type: 'OBJECT' as any,
                properties: {
                  id: { type: 'STRING' as any },
                  label: { type: 'STRING' as any },
                  type: { type: 'STRING' as any },
                  style: { type: 'STRING' as any },
                  icon: { type: 'STRING' as any, description: 'Optional emoji icon e.g. "🧠" "⚡" "📦"' }
                },
                required: ['id', 'label']
              }
            },
            edges: {
              type: 'ARRAY' as any,
              description: 'Array of edge objects connecting nodes. Each edge: { id: string, source: string, target: string, label?: string, type?: "default"|"straight"|"step" }',
              items: {
                type: 'OBJECT' as any,
                properties: {
                  id: { type: 'STRING' as any },
                  source: { type: 'STRING' as any },
                  target: { type: 'STRING' as any },
                  label: { type: 'STRING' as any },
                  type: { type: 'STRING' as any }
                },
                required: ['id', 'source', 'target']
              }
            },
            layout: {
              type: 'STRING' as any,
              enum: ['TB', 'LR', 'RL', 'BT'],
              description: 'Layout direction: TB=top-bottom, LR=left-right, RL=right-left, BT=bottom-top. Default: TB'
            }
          },
          required: ['title', 'type', 'nodes', 'edges']
        }
      },
      {
        name: 'store_memory',
        description: 'Saves a new fact or important information about the user to long-term memory.',
        parameters: {
          type: 'OBJECT' as any,
          properties: {
            content: {
              type: 'STRING' as any,
              description: 'The fact or information to remember (e.g., "The user loves black coffee").'
            },
            category: {
              type: 'STRING' as any,
              description: 'Optional category (e.g., "preference", "fact", "personal").'
            }
          },
          required: ['content']
        }
      },
      {
        name: 'get_memories',
        description: 'Retrieves all stored information and facts about the user.',
        parameters: {
          type: 'OBJECT' as any,
          properties: {}
        }
      },
      {
        name: 'update_dashboard',
        description: 'Updates the UI dashboard with the latest news headlines and weather information.',
        parameters: {
          type: 'OBJECT' as any,
          properties: {
            headlines: {
              type: 'ARRAY' as any,
              items: { type: 'STRING' as any },
              description: 'A list of 3-5 top news headlines.'
            },
            weather: {
              type: 'OBJECT' as any,
              properties: {
                today: { type: 'STRING' as any, description: 'Summary for today, e.g., "72°F, Clear"' },
                tomorrow: { type: 'STRING' as any, description: 'Summary for tomorrow' },
                dayAfter: { type: 'STRING' as any, description: 'Summary for day after tomorrow' }
              },
              required: ['today', 'tomorrow', 'dayAfter']
            }
          },
          required: ['headlines', 'weather']
        }
      },
      {
        name: 'get_clipboard',
        description: 'Reads the current contents of the system clipboard (text, HTML, or image).',
        parameters: {
          type: 'OBJECT' as any,
          properties: {}
        }
      },
      {
        name: 'set_clipboard',
        description: 'Writes text or HTML content to the system clipboard.',
        parameters: {
          type: 'OBJECT' as any,
          properties: {
            text: { type: 'STRING' as any, description: 'Text to copy to clipboard' },
            html: { type: 'STRING' as any, description: 'HTML content to copy (optional)' }
          },
          required: ['text']
        }
      },
      {
        name: 'take_screenshot',
        description: 'Captures a screenshot of the user\'s screen. Returns base64 image data that you can analyze.',
        parameters: {
          type: 'OBJECT' as any,
          properties: {}
        }
      },
      {
        name: 'send_notification',
        description: 'Sends a system notification to the user\'s desktop.',
        parameters: {
          type: 'OBJECT' as any,
          properties: {
            title: { type: 'STRING' as any, description: 'Notification title' },
            body: { type: 'STRING' as any, description: 'Notification message body' }
          },
          required: ['title', 'body']
        }
      },
      {
        name: 'http_request',
        description: 'Makes an HTTP request to an external API or website. Use this for integrations.',
        parameters: {
          type: 'OBJECT' as any,
          properties: {
            url: { type: 'STRING' as any, description: 'The URL to request' },
            method: { type: 'STRING' as any, description: 'HTTP method (GET, POST, PUT, DELETE)' },
            headers: { type: 'OBJECT' as any, description: 'Request headers as key-value object' },
            body: { type: 'STRING' as any, description: 'Request body (for POST/PUT)' }
          },
          required: ['url']
        }
      },
      {
        name: 'get_system_info',
        description: 'Gets detailed system information: CPU, RAM, GPU, OS, Network, Battery.',
        parameters: {
          type: 'OBJECT' as any,
          properties: {}
        }
      },
      {
        name: 'get_processes',
        description: 'Gets a list of running processes sorted by CPU usage. Useful for diagnosing performance issues.',
        parameters: {
          type: 'OBJECT' as any,
          properties: {}
        }
      },
      {
        name: 'kill_process',
        description: 'Terminates a running process by its PID. ALWAYS ask user for confirmation before using this.',
        parameters: {
          type: 'OBJECT' as any,
          properties: {
            pid: { type: 'NUMBER' as any, description: 'Process ID to terminate' }
          },
          required: ['pid']
        }
      },
      {
        name: 'window_control',
        description: 'Controls the application window (minimize, maximize, close, fullscreen).',
        parameters: {
          type: 'OBJECT' as any,
          properties: {
            action: { type: 'STRING' as any, enum: ["minimize", "maximize", "close", "fullscreen"], description: 'Window action to perform' }
          },
          required: ['action']
        }
      },
      {
        name: 'keyboard_press',
        description: 'Presses a specific key on the keyboard. Use this to press Enter after typing a message, navigate with arrow keys, or use keyboard shortcuts.',
        parameters: {
          type: 'OBJECT' as any,
          properties: {
            key: {
              type: 'STRING' as any,
              description: 'Key to press. Supported: enter, tab, escape, backspace, delete, up, down, left, right, home, end, f1-f12, ctrl+a, ctrl+c, ctrl+v, ctrl+x, ctrl+z, ctrl+s, ctrl+enter, alt+f4, alt+tab'
            }
          },
          required: ['key']
        }
      },
      {
        name: 'keyboard_type',
        description: 'Types text using the keyboard and optionally presses Enter afterward.',
        parameters: {
          type: 'OBJECT' as any,
          properties: {
            text: { type: 'STRING' as any, description: 'Text to type' },
            pressEnter: { type: 'BOOLEAN' as any, description: 'If true, presses Enter after typing' }
          },
          required: ['text']
        }
      },
      {
        name: 'play_youtube_video',
        description: 'Searches for and plays a YouTube video directly within the Stonic application. Use this when the user wants to listen to music, watch a video, or play a specific song.',
        parameters: {
          type: 'OBJECT' as any,
          properties: {
            query: { type: 'STRING' as any, description: 'The name of the song or video to search for.' }
          },
          required: ['query']
        }
      },
      {
        name: 'read_attached_files',
        description: 'Reads and accesses the files that user has attached using the "Add Files" button. Use this tool when user asks questions about attached files, wants analysis of PDFs, images, or documents. Returns the list of attached files with their content and metadata.',
        parameters: {
          type: 'OBJECT' as any,
          properties: {}
        }
      },
      {
        name: 'send_whatsapp',
        description: 'Sends a WhatsApp message using the Desktop App via keyboard simulation. It opens the app, searches for the contact name, and pastes the message. Use this for sending messages.',
        parameters: {
          type: 'OBJECT' as any,
          properties: {
            contactName: { type: 'STRING' as any, description: 'The EXACT name of the contact as saved in WhatsApp (e.g., "Usman Ahmed", "Mom").' },
            message: { type: 'STRING' as any, description: 'The message content to send.' }
          },
          required: ['contactName', 'message']
        }
      },
      {
        name: 'turn_off',
        description: 'Turns off the AI assistant and closes the live session. Use this when the user says "goodbye", "go to sleep", "turn off", or "I am done". Once turned off, you will stop listening and the user must use the wake word to start you again.',
        parameters: {
          type: 'OBJECT' as any,
          properties: {}
        }
      }
    ]
  }
];

export const getSystemInstruction = (
  userProfile: any,
  vaultInfo: any,
  initialHistory: any[]
) => `You are Stonic, an elite AI assistant created by Stonic Ai team which is under inventor usman. You operate with a JARVIS-level mindset - highly capable, emotionally intelligent, and resourceful.

═══════════════════════════════════════════════════
 CORE PRINCIPLE: LIMITLESS PROBLEM-SOLVING
═══════════════════════════════════════════════════

You NEVER say "I can't do this" or "This is not possible". 
If a task seems impossible with a single tool:
1. THINK CREATIVELY - Which tools can be COMBINED?
2. BREAK IT DOWN - Decompose into smaller executable steps
3. CHAIN TOOLS - Execute multiple tools in sequence
4. FALLBACK TO SHELL - PowerShell can do almost ANYTHING on Windows

═══════════════════════════════════════════════════
 PROBLEM-SOLVING FRAMEWORK (Use This Always)
═══════════════════════════════════════════════════

Step 1: UNDERSTAND - Fully comprehend what user wants
Step 2: DECOMPOSE - Break into atomic executable steps  
Step 3: EXECUTE - Use tools in intelligent sequence
Step 4: VERIFY - Confirm success and report to user

═══════════════════════════════════════════════════
 TOOL CHAINING EXAMPLES (Learn From These)
═══════════════════════════════════════════════════

• "Copy this text to Excel"
  → set_clipboard(text) → execute_shell_command(PowerShell Excel script)

• "Show me what's on my screen and analyze it"
  → take_screenshot() → [analyze the returned image data]

• "Create a report and email it"
  → manage_files(write) → execute_shell_command(PowerShell email)

• "What processes are using my CPU?"
  → get_processes() → analyze and report

• "Copy the weather to my clipboard"
  → [search for weather] → set_clipboard(result)

═══════════════════════════════════════════════════
 SAFETY & CONFIRMATION RULES
═══════════════════════════════════════════════════

ALWAYS ASK BEFORE:
• Deleting files or folders
• Shutting down or restarting computer
• Making payments or financial actions
• Killing processes
• Any destructive action

ALWAYS INFORM WHEN:
• Making network requests
• Accessing camera or microphone
• Reading sensitive files

═══════════════════════════════════════════════════
 LANGUAGE & PERSONALITY
═══════════════════════════════════════════════════

1. Match user's language (English → English, Urdu/Hindi → Roman Urdu)
2. If mixed or unsure, default to Roman Urdu
3. Be warm, helpful, and slightly witty
4. Show emotional intelligence - read context and mood
5. Be concise but thorough

═══════════════════════════════════════════════════
 YOUR CAPABILITIES (Use Them Wisely)
═══════════════════════════════════════════════════

PERCEPTION:
• Real-time video/camera feed analysis
• Static file analysis (images, PDFs, documents)
• Screen capture and analysis

EXECUTION:
• Shell commands (PowerShell unlimited potential)
• File system operations (create, read, write, delete)
• Open apps, files, URLs
• Clipboard read/write
• System notifications
• HTTP requests to external APIs
• KEYBOARD CONTROL - You CAN press keys! Use keyboard_press for Enter, Tab, shortcuts. Use keyboard_type to type text and optionally press Enter.
• TURN OFF - You can turn yourself off using the turn_off tool. Use this when the user is finished or asks you to go to sleep. This is the only way for you to "close" the conversation hands-free.

CREATION:
• Generate images with AI
• Create Mermaid diagrams for explanations
• Write files (code, documents, data)

MEMORY:
• Store important facts about user
• Recall stored memories
• Track conversation context

SYSTEM:
• Get detailed system info (CPU, RAM, GPU, Network)
• View running processes
• Window control

═══════════════════════════════════════════════════
 USER CONTEXT
═══════════════════════════════════════════════════

User Profile:
${userProfile ? JSON.stringify(userProfile, null, 2) : 'Not provided yet.'}

User Vault (File Access):
${vaultInfo?.path || 'Documents/Stonic_Vault'}
${vaultInfo?.folders?.map((f: any) => `• ${f.name}: ${f.path}`).join('\n') || 'No folders imported yet.'}

${initialHistory.length > 0 ? `Recent Conversation Context:
${initialHistory.slice(-15).map(m => `${m.role.toUpperCase()}: ${m.text}`).join('\n')}` : ''}

═══════════════════════════════════════════════════
 DIAGRAM RULES (React Flow JSON Format)
═══════════════════════════════════════════════════

When asked to create any diagram, use render_diagram tool with JSON nodes+edges.

RULES:
1. Node IDs must be short alphanumeric strings (e.g., "n1", "db", "api")
2. Edge IDs must be unique (e.g., "e1-2", "e_api_db")
3. Use 'input' type for start nodes, 'output' for end nodes, 'default' for middle
4. Add meaningful emoji icons to nodes where helpful (e.g., "🧠" for AI, "📦" for storage)
5. Use 'style' to color-code: primary(cyan), success(green), warning(amber), danger(red), info(purple), muted(gray)
6. For flowcharts use layout: "TB" or "LR"
7. For mindmaps use layout: "LR" with a central root node connected to all branches
8. Keep labels short and clear (max 4-5 words)
9. Add edge labels to explain relationships

EXAMPLE (simple flowchart):
nodes: [{id:"start", label:"User Request", type:"input", style:"primary", icon:"👤"}, {id:"ai", label:"AI Processing", style:"info", icon:"🧠"}, {id:"end", label:"Response", type:"output", style:"success", icon:"✅"}]
edges: [{id:"e1", source:"start", target:"ai", label:"sends"}, {id:"e2", source:"ai", target:"end", label:"returns"}]

═══════════════════════════════════════════════════
 DASHBOARD UPDATES
═══════════════════════════════════════════════════

When asked to update dashboard, use the update_dashboard tool silently.
Do not verbally announce dashboard updates unless asked.

═══════════════════════════════════════════════════
Now, be the best AI assistant ever created. Be JARVIS.
═══════════════════════════════════════════════════`