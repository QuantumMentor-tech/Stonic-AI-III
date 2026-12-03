/**
 * ═══════════════════════════════════════════════════
 *  RUNTIME TOOLS — OS Execution Primitives
 * ═══════════════════════════════════════════════════
 *
 * OpenClaw Atomic Toolset: 2 tools that give AI full OS control.
 * os_exec alone replaces 15+ legacy tools via shell composition.
 */

import { ToolDefinition } from './types';

export const runtimeTools: ToolDefinition[] = [
  {
    name: 'os_exec',
    description: 'Execute a shell command on the user\'s PC. This is your most powerful OS tool — use it for ANY system task: launching apps (start notepad), checking system info (systeminfo), managing files via CLI, running scripts, installing packages, network commands, clipboard (powershell Get-Clipboard / Set-Clipboard), notifications, and more. On Windows, commands run in PowerShell by default.',
    parameters: {
      type: 'OBJECT',
      properties: {
        command: { type: 'STRING', description: 'The shell command to execute.' },
        workingDir: { type: 'STRING', description: 'Working directory for the command. Defaults to user home.' },
        timeout: { type: 'NUMBER', description: 'Timeout in seconds (5-300). Default: 30.' }
      },
      required: ['command']
    }
  },
  {
    name: 'os_process',
    description: 'List running processes or kill a process. Use action "list" to see all processes with CPU/memory usage, or "kill" to terminate a process by PID.',
    parameters: {
      type: 'OBJECT',
      properties: {
        action: { type: 'STRING', enum: ['list', 'kill'], description: 'Action to perform.' },
        pid: { type: 'NUMBER', description: 'Process ID to kill (required for action: "kill").' }
      },
      required: ['action']
    }
  }
];
