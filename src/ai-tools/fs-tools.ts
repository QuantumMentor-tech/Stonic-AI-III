/**
 * ═══════════════════════════════════════════════════
 *  FILE SYSTEM TOOLS — Atomic FS Primitives
 * ═══════════════════════════════════════════════════
 *
 * OpenClaw Atomic Toolset: 3 tools for all file operations.
 * Replaces manage_files (8 ops), search_files, read_attached_files.
 */

import { ToolDefinition } from './types';

export const fsTools: ToolDefinition[] = [
  {
    name: 'fs_read',
    description: 'Read a file\'s content or list a directory\'s contents. For files: returns text content with line numbers. For directories: returns file/folder listing with sizes and dates. Use absolute paths only.',
    parameters: {
      type: 'OBJECT',
      properties: {
        path: { type: 'STRING', description: 'Absolute path to file or directory.' },
        offset: { type: 'NUMBER', description: 'Start reading from this line number (1-based). Useful for large files.' },
        limit: { type: 'NUMBER', description: 'Maximum number of lines to read. Default: 2000.' }
      },
      required: ['path']
    }
  },
  {
    name: 'fs_write',
    description: 'Write content to a file (creates or overwrites) or create a directory. Parent directories are created automatically. Use absolute paths only.',
    parameters: {
      type: 'OBJECT',
      properties: {
        path: { type: 'STRING', description: 'Absolute path for the file or directory.' },
        content: { type: 'STRING', description: 'File content to write. Omit for directory creation.' },
        isDirectory: { type: 'BOOLEAN', description: 'Set true to create a directory instead of a file.' }
      },
      required: ['path']
    }
  },
  {
    name: 'fs_edit',
    description: 'Edit a file by replacing a specific text segment with new text. The old_text must exist exactly once in the file. Use this for surgical edits instead of rewriting entire files with fs_write.',
    parameters: {
      type: 'OBJECT',
      properties: {
        path: { type: 'STRING', description: 'Absolute path to the file.' },
        old_text: { type: 'STRING', description: 'Exact text to find in the file (must appear exactly once).' },
        new_text: { type: 'STRING', description: 'Replacement text.' }
      },
      required: ['path', 'old_text', 'new_text']
    }
  }
];
