import {
  inspectVoiceDelegationTask,
  listVoiceDelegationTasks,
  restartVoiceDelegationTask,
  startVoiceDelegationTask,
  stopVoiceDelegationTask,
} from '../../lib/voice-delegation-manager';
import type {
  ActiveBackgroundRun,
  AgentRunProgressEvent,
} from '../../lib/background-agent-gateway';
import type { DelegationDispatchResult } from '../../types/gemini-live';
import { countTokens } from '../../lib/token-utils';
import {
  SkillExecutor,
  ToolExecutionContext,
  ToolExecutionResult,
} from '../types';

const QUERY_RECENT_CHAT_MIN_MESSAGES = 10;
const QUERY_RECENT_CHAT_MAX_MESSAGES = 20;
const QUERY_RECENT_CHAT_MAX_TOKENS = 8000;
const USER_PROFILE_TEMPLATE = `# About You

*Cortexa learns about you over time and updates this file.*

- **Name:** 
- **Preferred Language:** 
- **Timezone:** 
- **Notes:** 

## Context

*(Projects, preferences, and things Cortexa has learned about you.)*
`;

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const ensureUserProfileTemplate = (content: string) => {
  const normalized = String(content || '').trim();
  return normalized ? normalized : USER_PROFILE_TEMPLATE.trim();
};

const extractUserProfileField = (content: string, label: string) => {
  const regex = new RegExp(`^- \\*\\*${escapeRegExp(label)}:\\*\\*\\s*(.*)$`, 'm');
  return content.match(regex)?.[1]?.trim() || '';
};

const replaceUserProfileField = (content: string, label: string, nextValue: string) => {
  const regex = new RegExp(`(^- \\*\\*${escapeRegExp(label)}:\\*\\*\\s*).*$`, 'm');
  const replacement = `$1${String(nextValue || '').trim()}`;
  if (regex.test(content)) {
    return content.replace(regex, replacement);
  }

  const contextHeader = '\n## Context';
  if (content.includes(contextHeader)) {
    return content.replace(contextHeader, `\n- **${label}:** ${String(nextValue || '').trim()}${contextHeader}`);
  }

  return `${content.trim()}\n- **${label}:** ${String(nextValue || '').trim()}\n`;
};

const extractUserProfileContext = (content: string) => {
  const match = content.match(/## Context\s*([\s\S]*)$/);
  return match?.[1]?.trim() || '';
};

const replaceUserProfileContext = (content: string, nextContext: string) => {
  const normalizedContext = String(nextContext || '').trim();
  const renderedContext = normalizedContext || '*(Projects, preferences, and things Cortexa has learned about you.)*';
  if (/## Context\s*[\s\S]*$/.test(content)) {
    return content.replace(/## Context\s*[\s\S]*$/, `## Context\n\n${renderedContext}\n`);
  }

  return `${content.trim()}\n\n## Context\n\n${renderedContext}\n`;
};

const normalizeContextBullet = (value: string) => {
  const trimmed = String(value || '').trim();
  if (!trimmed) return '';
  return trimmed.replace(/^[-*+]\s*/, '').trim();
};

const appendUserProfileContextEntries = (content: string, entries: string[]) => {
  const cleanedEntries = entries
    .map(normalizeContextBullet)
    .filter(Boolean);

  if (cleanedEntries.length === 0) return content;

  const existingContext = extractUserProfileContext(content);
  const existingLines = existingContext
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((line) => !line.startsWith('*('));

  const existingNormalized = new Set(
    existingLines.map((line) => normalizeContextBullet(line).toLowerCase())
  );

  const nextLines = [...existingLines];
  for (const entry of cleanedEntries) {
    const normalized = entry.toLowerCase();
    if (existingNormalized.has(normalized)) continue;
    nextLines.push(`- ${entry}`);
    existingNormalized.add(normalized);
  }

  return replaceUserProfileContext(content, nextLines.join('\n'));
};

const getUserProfilePayload = (content: string) => ({
  name: extractUserProfileField(content, 'Name'),
  preferredLanguage: extractUserProfileField(content, 'Preferred Language'),
  timezone: extractUserProfileField(content, 'Timezone'),
  notes: extractUserProfileField(content, 'Notes'),
  context: extractUserProfileContext(content),
  source: 'USER.md',
});

const clampRecentChatTextToBudget = (text: string, remainingTokens: number) => {
  let next = String(text || '').trim();
  if (!next || remainingTokens <= 0) return '';

  let attempts = 0;
  while (countTokens(next) > remainingTokens && attempts < 8) {
    const currentTokens = countTokens(next);
    const ratio = Math.max(0.2, Math.min(0.95, (remainingTokens / currentTokens) * 0.9));
    const targetChars = Math.max(120, Math.floor(next.length * ratio));
    next = `${next.slice(0, targetChars).trim()}...`;
    attempts += 1;
  }

  return countTokens(next) <= remainingTokens ? next : '';
};

const formatProgressEvent = (event: AgentRunProgressEvent) => ({
  timestamp: event.timestamp,
  status: event.status,
  summary: event.summary,
  detail: event.detail || '',
});

const formatTaskListItem = (run: ActiveBackgroundRun) => ({
  runId: run.runId,
  taskLabel: run.taskLabel,
  status: run.status,
  startedAt: run.startedAt,
  updatedAt: run.updatedAt || run.startedAt,
  summary: run.summary || '',
  detail: run.detail || '',
  latestProgress: run.latestProgress ? formatProgressEvent(run.latestProgress) : null,
});

const formatTaskInspectData = (run: ActiveBackgroundRun) => ({
  runId: run.runId,
  taskLabel: run.taskLabel,
  status: run.status,
  startedAt: run.startedAt,
  updatedAt: run.updatedAt || run.startedAt,
  summary: run.summary || '',
  detail: run.detail || '',
  error: run.error || '',
  originalTask: run.originalTask || run.taskLabel,
  taskContext: run.taskContext || '',
  correctionHistory: run.correctionHistory || [],
  restartOfRunId: run.restartOfRunId || '',
  latestProgress: run.latestProgress ? formatProgressEvent(run.latestProgress) : null,
  recentEvents: (run.recentEvents || []).map(formatProgressEvent),
});

const createAccessDeniedResponse = (reason: string): ToolExecutionResult => ({
  success: false,
  error: reason,
  errorCode: 'PERMISSION_DENIED',
  errorCategory: 'permanent',
  retryable: false,
});

const createInvalidArgsResponse = (reason: string): ToolExecutionResult => ({
  success: false,
  error: reason,
  errorCode: 'INVALID_ARGS',
  errorCategory: 'permanent',
  retryable: false,
});

const formatDelegationStartResult = (
  dispatchResult: DelegationDispatchResult | 'ERROR_LIMIT_REACHED' | 'ERROR_ACCESS_DENIED' | null,
  priority: 'normal' | 'urgent'
): ToolExecutionResult => {
  if (dispatchResult === 'ERROR_LIMIT_REACHED') {
    return createAccessDeniedResponse(
      'Failed to start the background task because the text worker request limit has been reached.'
    );
  }

  if (dispatchResult === 'ERROR_ACCESS_DENIED') {
    return createAccessDeniedResponse(
      'Failed to start the background task because text worker access is currently denied.'
    );
  }

  if (!dispatchResult) {
    return {
      success: false,
      error: 'Background supervisor did not acknowledge the task start.',
      errorCode: 'UNKNOWN_ERROR',
      errorCategory: 'transient',
      retryable: false,
    };
  }

  if (!dispatchResult.accepted) {
    if (dispatchResult.reason === 'duplicate') {
      return {
        success: true,
        result:
          dispatchResult.message ||
          `This child task is already running with run ID ${dispatchResult.runId}. It is still in progress, so do not launch it again.`,
        data: {
          runId: dispatchResult.runId,
          startedAt: dispatchResult.startedAt,
          reused: true,
          status: 'running',
        },
      };
    }

    return {
      success: true,
      result:
        dispatchResult.message ||
        'Background supervisor is already at its safe task limit. Existing child tasks are still running.',
      data: {
        activeRunIds: dispatchResult.activeRunIds || [],
        limitHit: true,
        status: 'running',
      },
    };
  }

  return {
    success: true,
    result: `Background task started with run ID ${dispatchResult.runId} and is now running in the background. Do not tell the user it is completed yet.`,
    data: {
      runId: dispatchResult.runId,
      startedAt: dispatchResult.startedAt,
      priority,
      status: 'running',
    },
  };
};

const executeParentDelegateTask = async (args: any) => {
  const taskDescription = args?.task;
  const taskContext = args?.context;
  const priority = args?.priority === 'urgent' ? 'urgent' : 'normal';

  if (!taskDescription || typeof taskDescription !== 'string' || taskDescription.trim().length < 5) {
    return createInvalidArgsResponse(
      'task is required and must be at least 5 characters long.'
    );
  }

  const dispatchResult = await startVoiceDelegationTask({
    taskDescription: taskDescription.trim(),
    taskContext: typeof taskContext === 'string' ? taskContext.trim() : undefined,
    priority,
    source: 'voice_delegation',
  });

  return formatDelegationStartResult(dispatchResult, priority);
};

const executeParentListTasks = () => {
  const runs = listVoiceDelegationTasks();
  const tasks = runs.map(formatTaskListItem);

  if (tasks.length === 0) {
    return {
      success: true,
      result: 'No active child background tasks are running right now.',
      data: { count: 0, tasks: [] },
    };
  }

  const summary = tasks
    .map((task) => `${task.runId}: ${task.status} - ${task.summary || task.taskLabel}`)
    .join('\n');

  return {
    success: true,
    result: `Found ${tasks.length} active child background task(s):\n${summary}`,
    data: {
      count: tasks.length,
      tasks,
    },
  };
};

const executeParentInspectTask = (args: any) => {
  const runId = typeof args?.run_id === 'string' ? args.run_id.trim() : '';
  if (!runId) {
    return createInvalidArgsResponse('run_id is required.');
  }

  const run = inspectVoiceDelegationTask(runId);
  if (!run) {
    return createInvalidArgsResponse(`No active child background task found for run ID ${runId}.`);
  }

  return {
    success: true,
    result: `Inspection for ${run.runId}: status=${run.status}, summary="${run.summary || run.taskLabel}"`,
    data: formatTaskInspectData(run),
  };
};

const executeParentStopTask = (args: any) => {
  const runId = typeof args?.run_id === 'string' ? args.run_id.trim() : undefined;
  const stopResult = stopVoiceDelegationTask(runId || undefined);

  if (!stopResult.success) {
    return createInvalidArgsResponse(stopResult.message);
  }

  return {
    success: true,
    result: `${stopResult.message} Tell the user the background task has been cancelled.`,
    data: {
      runId: stopResult.run?.runId || '',
      stoppedAt: Date.now(),
      status: 'cancelled',
    },
  };
};

const executeParentRestartTask = async (args: any) => {
  const runId = typeof args?.run_id === 'string' ? args.run_id.trim() : '';
  const correctionContext =
    typeof args?.correction_context === 'string' ? args.correction_context.trim() : '';
  const priority = args?.priority === 'urgent' ? 'urgent' : 'normal';

  if (!runId) {
    return createInvalidArgsResponse('run_id is required.');
  }

  if (!correctionContext) {
    return createInvalidArgsResponse('correction_context is required.');
  }

  const restartResult = await restartVoiceDelegationTask(runId, correctionContext, priority);
  if (!restartResult.success && !restartResult.dispatchResult) {
    return createInvalidArgsResponse(restartResult.message);
  }

  if (
    restartResult.dispatchResult === 'ERROR_LIMIT_REACHED' ||
    restartResult.dispatchResult === 'ERROR_ACCESS_DENIED'
  ) {
    const errorResult = formatDelegationStartResult(restartResult.dispatchResult, priority);
    return {
      ...errorResult,
      error: `${restartResult.message} ${errorResult.error || ''}`.trim(),
    };
  }

  if (
    restartResult.dispatchResult &&
    typeof restartResult.dispatchResult === 'object' &&
    restartResult.dispatchResult.accepted
  ) {
    return {
      success: true,
      result: `Stopped ${runId} and started replacement run ${restartResult.dispatchResult.runId}. The corrected child task is now running. Do not say it is completed yet.`,
      data: {
        previousRunId: runId,
        runId: restartResult.dispatchResult.runId,
        startedAt: restartResult.dispatchResult.startedAt,
        priority,
        status: 'running',
      },
    };
  }

  if (
    restartResult.dispatchResult &&
    typeof restartResult.dispatchResult === 'object' &&
    !restartResult.dispatchResult.accepted
  ) {
    return {
      success: true,
      result: `${restartResult.message} ${restartResult.dispatchResult.message}`.trim(),
      data: {
        previousRunId: runId,
        replacementStarted: false,
        reason: restartResult.dispatchResult.reason,
        activeRunIds:
          restartResult.dispatchResult.reason === 'busy'
            ? restartResult.dispatchResult.activeRunIds || []
            : [],
      },
    };
  }

  return {
    success: true,
    result: restartResult.message,
    data: {
      previousRunId: runId,
      replacementStarted: false,
    },
  };
};

export const orchestrationExecutor: SkillExecutor = {
  execute: async (
    toolName: string,
    args: any,
    context: ToolExecutionContext
  ): Promise<ToolExecutionResult> => {
    const { electronAPI, addLog } = context;

    switch (toolName) {
      case 'parent_delegate_task':
      case 'delegate_task': {
        addLog('info', 'Parent supervisor is starting a background child task.');
        return executeParentDelegateTask(args);
      }

      case 'parent_list_tasks': {
        addLog('tool', 'Parent supervisor is listing active child tasks.');
        return executeParentListTasks();
      }

      case 'parent_inspect_task': {
        addLog('tool', `Parent supervisor is inspecting child task "${args?.run_id || ''}".`);
        return executeParentInspectTask(args);
      }

      case 'parent_stop_task':
      case 'stop_chatbot': {
        addLog('info', 'Parent supervisor is stopping a child task.');
        return executeParentStopTask(args);
      }

      case 'parent_restart_task': {
        addLog('info', `Parent supervisor is restarting child task "${args?.run_id || ''}".`);
        return executeParentRestartTask(args);
      }

      case 'query_user_profile': {
        addLog('tool', 'Reading durable user profile from USER.md');

        try {
          const section = typeof args?.section === 'string' ? args.section : 'full';
          const bootstrapData = await electronAPI.invoke('read-bootstrap-files');
          const userContent = ensureUserProfileTemplate(bootstrapData?.user || '');
          const profile = getUserProfilePayload(userContent);

          if (section === 'identity') {
            const identityLines = [
              `Name: ${profile.name || '(not set)'}`,
              `Preferred Language: ${profile.preferredLanguage || '(not set)'}`,
              `Timezone: ${profile.timezone || '(not set)'}`,
            ];
            return {
              success: true,
              result: `USER.md identity profile:\n${identityLines.join('\n')}`,
              data: profile,
            };
          }

          if (section === 'notes') {
            return {
              success: true,
              result: profile.notes
                ? `USER.md notes:\n${profile.notes}`
                : 'USER.md notes are currently empty.',
              data: profile,
            };
          }

          if (section === 'context') {
            return {
              success: true,
              result: profile.context
                ? `USER.md context:\n${profile.context}`
                : 'USER.md context section is currently empty.',
              data: profile,
            };
          }

          return {
            success: true,
            result: userContent,
            data: profile,
          };
        } catch (err: any) {
          return { success: false, error: `Failed to read USER.md: ${err.message}` };
        }
      }

      case 'update_user_profile': {
        addLog('tool', 'Updating durable user profile in USER.md');

        const updates: string[] = [];

        try {
          const bootstrapData = await electronAPI.invoke('read-bootstrap-files');
          let nextProfile = ensureUserProfileTemplate(bootstrapData?.user || '');

          const fieldUpdates: Array<{ label: string; value: unknown; key: string }> = [
            { label: 'Name', value: args?.name, key: 'name' },
            { label: 'Preferred Language', value: args?.preferredLanguage, key: 'preferredLanguage' },
            { label: 'Timezone', value: args?.timezone, key: 'timezone' },
            { label: 'Notes', value: args?.notes, key: 'notes' },
          ];

          for (const field of fieldUpdates) {
            if (typeof field.value === 'string') {
              nextProfile = replaceUserProfileField(nextProfile, field.label, field.value);
              updates.push(field.key);
            }
          }

          if (typeof args?.replaceContext === 'string') {
            nextProfile = replaceUserProfileContext(nextProfile, args.replaceContext);
            updates.push('context');
          } else {
            const contextEntries = [
              typeof args?.contextEntry === 'string' ? args.contextEntry : '',
              ...(Array.isArray(args?.contextEntries) ? args.contextEntries.filter((value: unknown) => typeof value === 'string') : []),
            ].filter(Boolean) as string[];

            if (contextEntries.length > 0) {
              nextProfile = appendUserProfileContextEntries(nextProfile, contextEntries);
              updates.push('context');
            }
          }

          if (updates.length === 0) {
            return createInvalidArgsResponse(
              'Provide at least one field to update in USER.md (name, preferredLanguage, timezone, notes, contextEntry, contextEntries, or replaceContext).'
            );
          }

          const didWrite = await electronAPI.invoke('write-bootstrap-file', {
            filename: 'USER.md',
            content: `${nextProfile.trim()}\n`,
          });

          if (!didWrite) {
            return {
              success: false,
              error: 'write-bootstrap-file returned false while updating USER.md.',
              errorCode: 'UNKNOWN_ERROR',
              errorCategory: 'transient',
              retryable: true,
            };
          }

          return {
            success: true,
            result: `USER.md updated successfully. Fields changed: ${Array.from(new Set(updates)).join(', ')}.`,
            data: {
              updatedFields: Array.from(new Set(updates)),
              source: 'USER.md',
              profile: getUserProfilePayload(nextProfile),
            },
          };
        } catch (err: any) {
          return { success: false, error: `Failed to update USER.md: ${err.message}` };
        }
      }

      case 'store_memory': {
        const { content, category } = args;

        if (!content || typeof content !== 'string') {
          return { success: false, error: 'Content is required.' };
        }

        addLog('tool', 'Storing memory', { category });

        try {
          const bootstrapFiles = await electronAPI.invoke('read-bootstrap-files');
          const existingMemory = bootstrapFiles?.memory || '# Cortexa Long-Term Memory\n\n---\n';
          const dateStr = new Date().toLocaleDateString();
          const newEntry = `- [${dateStr}] ${category ? `[${category}] ` : ''}${content}`;
          
          // Prepend new memory to the top of the content
          const updated = newEntry + '\n' + (existingMemory || '');
          
          await electronAPI.invoke('write-bootstrap-file', { filename: 'MEMORY.md', content: updated });

          try {
            const currentMemories = await electronAPI.invoke('load-memories');
            const newMemory = {
              id: Date.now().toString(),
              content,
              category: category || 'personal',
              timestamp: Date.now(),
            };
            const updatedArr = [newMemory, ...currentMemories];
            await electronAPI.invoke('save-memories', updatedArr);
            if (context.onMemoriesUpdated) context.onMemoriesUpdated(updatedArr);
          } catch {
            // Legacy sync is optional.
          }

          return { success: true, result: 'Memory stored successfully.' };
        } catch (err: any) {
          return { success: false, error: `Failed to store memory: ${err.message}` };
        }
      }

      case 'query_memory': {
        addLog('tool', 'Retrieving stored memories');

        try {
          const bootstrapData = await electronAPI.invoke('read-bootstrap-files');
          const memoryContent = bootstrapData?.memory || '';
          const entries = memoryContent
            .split('\n')
            .filter((line: string) => line.trim().startsWith('-'))
            .map((line: string) => line.trim());

          return {
            success: true,
            result:
              entries.length > 0
                ? `Found ${entries.length} stored memories:\n${entries.join('\n')}`
                : 'No memories stored yet.',
            data: { count: entries.length, entries, source: 'MEMORY.md' },
          };
        } catch (err: any) {
          return { success: false, error: `Failed to retrieve memories: ${err.message}` };
        }
      }

      case 'query_recent_chat': {
        addLog('tool', 'Retrieving recent chat context');

        try {
          const requestedLimit = Number(args?.limit || QUERY_RECENT_CHAT_MIN_MESSAGES);
          const limit = Math.max(
            QUERY_RECENT_CHAT_MIN_MESSAGES,
            Math.min(
              QUERY_RECENT_CHAT_MAX_MESSAGES,
              Number.isFinite(requestedLimit) ? requestedLimit : QUERY_RECENT_CHAT_MIN_MESSAGES
            )
          );
          const visibleMessages = (context.getRecentMessages?.() || [])
            .filter((message: any) => {
              const text = String(message?.text || '').trim();
              if (!text) return false;
              if (message?.isHidden || message?.isStreaming) return false;
              if (
                text.startsWith('[RECOVERY]') ||
                text.startsWith('[DELEGATION_COMPLETE]') ||
                text.startsWith('[SYSTEM_DATA_LOAD]') ||
                text.startsWith('[Attached ')
              ) {
                return false;
              }
              return true;
            });

          const selectedMessages: any[] = [];
          let usedTokens = 0;

          for (let index = visibleMessages.length - 1; index >= 0; index -= 1) {
            const message = visibleMessages[index];
            const roleLabel = message.role === 'assistant' ? 'Assistant' : 'User';
            const prefix = `${selectedMessages.length + 1}. ${roleLabel}: `;
            const remainingTokens = QUERY_RECENT_CHAT_MAX_TOKENS - usedTokens - countTokens(prefix);
            if (remainingTokens <= 0) break;

            const trimmedText = clampRecentChatTextToBudget(String(message.text || '').trim(), remainingTokens);
            if (!trimmedText) continue;

            const lineTokens = countTokens(`${prefix}${trimmedText}`);
            if (usedTokens + lineTokens > QUERY_RECENT_CHAT_MAX_TOKENS) {
              continue;
            }

            selectedMessages.unshift({
              ...message,
              text: trimmedText,
            });
            usedTokens += lineTokens;

            if (selectedMessages.length >= limit) {
              break;
            }
          }

          const lines = selectedMessages.map((message: any, index: number) => {
            const roleLabel = message.role === 'assistant' ? 'Assistant' : 'User';
            return `${index + 1}. ${roleLabel}: ${String(message.text || '').trim()}`;
          });

          return {
            success: true,
            result: lines.length > 0
              ? `Recent chat context (${lines.length} messages):\n${lines.join('\n')}`
              : 'No recent visible chat context found in the current session.',
            data: {
              count: selectedMessages.length,
              tokenCount: usedTokens,
              messageLimit: limit,
              tokenLimit: QUERY_RECENT_CHAT_MAX_TOKENS,
              entries: selectedMessages.map((message: any) => ({
                role: message.role,
                text: String(message.text || '').trim(),
                timestamp: message.timestamp,
                source: message.source || 'chat',
              })),
              source: 'current_chat_session',
            },
          };
        } catch (err: any) {
          return { success: false, error: `Failed to retrieve recent chat context: ${err.message}` };
        }
      }

      case 'load_skill': {
        const skillName = args?.skill_name;

        if (!skillName || typeof skillName !== 'string') {
          return {
            success: false,
            error: 'skill_name is required.',
            errorCode: 'INVALID_ARGS',
            errorCategory: 'permanent',
            retryable: false,
          };
        }

        addLog('tool', `Loading skill: "${skillName}"`);

        try {
          const result = await electronAPI.invoke('skills-load-content', { skillName });

          if (result?.error || !result?.success) {
            return {
              success: false,
              error: result?.error || `Skill "${skillName}" could not be loaded.`,
              errorCode: 'INVALID_ARGS',
              errorCategory: 'permanent',
              retryable: false,
            };
          }

          addLog('success', `Skill loaded: "${skillName}"`);

          return {
            success: true,
            result: `=== SKILL: ${skillName} ===\n\n${result.content}\n\n=== END OF SKILL ===\n\nNow follow these instructions exactly to complete the user's task.`,
            data: { skillName, isCore: result.isCore },
          };
        } catch (err: any) {
          return {
            success: false,
            error: `Failed to load skill: ${err.message}`,
            errorCode: 'UNKNOWN_ERROR',
            errorCategory: 'transient',
            retryable: true,
          };
        }
      }

      case 'ask_user': {
        const { question } = args;

        if (!question || typeof question !== 'string') {
          return { success: false, error: 'Question is required.' };
        }

        addLog('info', `Asking user: "${question.slice(0, 100)}"`);

        return {
          success: true,
          result: question,
          _breakLoop: true,
        };
      }

      case 'end_session': {
        addLog('info', '💤 AI is going to sleep — ending live session by self-request.');
        setTimeout(() => {
          if (context.cleanup) {
            context.cleanup();
          }
        }, 3000);
        return {
          success: true,
          result: 'Session is ending now. Say your goodbye to the user quickly — the connection will close in a few seconds.',
        };
      }

      case 'print_news': {
        const headlines = args?.headlines;
        if (!Array.isArray(headlines) || headlines.length === 0) {
          return {
            success: false,
            error: 'headlines array is required and must contain at least one item.',
            errorCode: 'INVALID_ARGS' as any,
            errorCategory: 'permanent' as any,
            retryable: false,
          };
        }
        addLog('tool', `📰 Printing ${headlines.length} news headlines to dashboard`);
        const newsData = headlines
          .filter((h: any) => h && typeof h.title === 'string' && typeof h.description === 'string')
          .map((h: any) => ({
            title: String(h.title).trim(),
            description: String(h.description).trim(),
          }));
        if (newsData.length === 0) {
          return {
            success: false,
            error: 'No valid headlines found. Each headline must have a title and description string.',
            errorCode: 'INVALID_ARGS' as any,
            errorCategory: 'permanent' as any,
            retryable: false,
          };
        }
        if (context.onDashboardUpdated) {
          context.onDashboardUpdated({ news: newsData });
        }
        return {
          success: true,
          result: `${newsData.length} news headlines printed to the dashboard News Intel section successfully.`,
        };
      }

      
      case 'manage_tasks': {
        const {
          action,
          text, id: taskId, priority, category,   // single-item fields
          tasks: bulkTasks, ids: bulkIds, texts: bulkTexts,  // bulk fields
        } = args;
        if (!action) return { success: false, error: 'action is required' };

        try {
          const currentTasks: any[] = (await electronAPI.invoke('load-tasks')) || [];

          // ── LIST ──────────────────────────────────────────────────────────────
          if (action === 'list') {
            if (currentTasks.length === 0) {
              return { success: true, result: 'Task list is empty.', data: { count: 0, tasks: [] } };
            }
            const pending = currentTasks.filter((t: any) => !t.completed);
            const done    = currentTasks.filter((t: any) => t.completed);
            const fmt = (t: any) =>
              `  • [${t.id}] ${t.text} (${t.priority || 'medium'} | ${t.category || 'Personal'})`;
            const lines: string[] = [
              `Total: ${currentTasks.length} task(s) — ${pending.length} pending, ${done.length} done.`,
            ];
            if (pending.length) lines.push('PENDING:\n' + pending.map(fmt).join('\n'));
            if (done.length)    lines.push('DONE:\n'    + done.map(fmt).join('\n'));
            return {
              success: true,
              result: lines.join('\n\n'),
              data: { count: currentTasks.length, pending: pending.length, done: done.length, tasks: currentTasks },
            };
          }

          // ── ADD (single or bulk) ───────────────────────────────────────────
          if (action === 'add') {
            const toCreate: Array<{ text: string; priority?: string; category?: string }> = [];

            // Bulk via tasks array
            if (Array.isArray(bulkTasks) && bulkTasks.length > 0) {
              for (const t of bulkTasks) {
                if (t?.text?.trim()) toCreate.push(t);
              }
            }
            // Single via text field
            if (text?.trim()) {
              toCreate.push({ text: text.trim(), priority, category });
            }

            if (toCreate.length === 0) {
              return { success: false, error: 'Provide "text" for a single task or "tasks" array for bulk add.' };
            }

            const now = Date.now();
            const newTasks = toCreate.map((t, i) => ({
              id: (now + i).toString(),
              text: t.text.trim(),
              completed: false,
              priority: t.priority || 'medium',
              category: t.category || 'Personal',
              timestamp: now + i,
            }));
            const updatedTasks = [...newTasks, ...currentTasks];
            await electronAPI.invoke('save-tasks', updatedTasks);
            if (context.onTasksUpdated) context.onTasksUpdated(updatedTasks);
            addLog('success', `${newTasks.length} task(s) added.`);
            return {
              success: true,
              result: newTasks.length === 1
                ? `Task "${newTasks[0].text}" added.`
                : `${newTasks.length} tasks added:\n` + newTasks.map(t => `  • ${t.text}`).join('\n'),
              data: { added: newTasks },
            };
          }

          // ── COMPLETE / INCOMPLETE ─────────────────────────────────────────
          if (action === 'complete' || action === 'incomplete') {
            const isDone = action === 'complete';

            // Resolve target IDs
            const targetIds = new Set<string>();

            if (Array.isArray(bulkIds)) bulkIds.forEach((id: string) => targetIds.add(id));
            if (taskId) targetIds.add(taskId);

            // Match by text keywords
            const keywordsToMatch = [
              ...(Array.isArray(bulkTexts) ? bulkTexts : []),
              ...(text ? [text] : []),
            ].map((k: string) => k.toLowerCase());

            if (keywordsToMatch.length > 0) {
              for (const t of currentTasks) {
                const tl = (t.text || '').toLowerCase();
                if (keywordsToMatch.some((kw: string) => tl.includes(kw))) targetIds.add(t.id);
              }
            }

            if (targetIds.size === 0) {
              return { success: false, error: 'No tasks identified. Provide id(s), ids array, text, or texts array.' };
            }

            const affected: string[] = [];
            const updatedTasks = currentTasks.map((t: any) => {
              if (targetIds.has(t.id)) { affected.push(t.text); return { ...t, completed: isDone }; }
              return t;
            });
            await electronAPI.invoke('save-tasks', updatedTasks);
            if (context.onTasksUpdated) context.onTasksUpdated(updatedTasks);
            const label = isDone ? 'completed' : 'marked incomplete';
            return {
              success: true,
              result: affected.length === 1
                ? `Task "${affected[0]}" ${label}.`
                : `${affected.length} tasks ${label}:\n` + affected.map(t => `  • ${t}`).join('\n'),
              data: { affected },
            };
          }

          // ── DELETE ────────────────────────────────────────────────────────
          if (action === 'delete') {
            const targetIds = new Set<string>();

            if (Array.isArray(bulkIds)) bulkIds.forEach((id: string) => targetIds.add(id));
            if (taskId) targetIds.add(taskId);

            const keywordsToMatch = [
              ...(Array.isArray(bulkTexts) ? bulkTexts : []),
              ...(text ? [text] : []),
            ].map((k: string) => k.toLowerCase());

            if (keywordsToMatch.length > 0) {
              for (const t of currentTasks) {
                const tl = (t.text || '').toLowerCase();
                if (keywordsToMatch.some((kw: string) => tl.includes(kw))) targetIds.add(t.id);
              }
            }

            if (targetIds.size === 0) {
              return { success: false, error: 'No tasks identified. Provide id, ids, text, or texts.' };
            }

            const deleted = currentTasks.filter((t: any) => targetIds.has(t.id)).map((t: any) => t.text);
            const updatedTasks = currentTasks.filter((t: any) => !targetIds.has(t.id));
            await electronAPI.invoke('save-tasks', updatedTasks);
            if (context.onTasksUpdated) context.onTasksUpdated(updatedTasks);
            addLog('success', `${deleted.length} task(s) deleted.`);
            return {
              success: true,
              result: deleted.length === 1
                ? `Task "${deleted[0]}" deleted.`
                : `${deleted.length} tasks deleted:\n` + deleted.map((t: string) => `  • ${t}`).join('\n'),
              data: { deleted },
            };
          }

          return { success: false, error: `Unknown action "${action}". Use: list, add, complete, incomplete, delete.` };
        } catch (e: any) {
          return { success: false, error: `Failed to manage tasks: ${e.message}` };
        }
      }

      case 'manage_notes': {
        const {
          action,
          title, content: noteContent, id: noteId,   // single-item fields
          ids: bulkIds, notes: bulkNotes,              // bulk fields
        } = args;
        if (!action) return { success: false, error: 'action is required' };

        try {
          const currentNotes: any[] = (await electronAPI.invoke('load-notes')) || [];
          const NOTE_COLORS = ['bg-j-cyan/5', 'bg-purple-500/5', 'bg-amber-500/5', 'bg-emerald-500/5', 'bg-rose-500/5'];
          const randomColor = () => NOTE_COLORS[Math.floor(Math.random() * NOTE_COLORS.length)];

          // ── LIST (lightweight — titles + IDs only, NO content) ────────────
          if (action === 'list') {
            if (currentNotes.length === 0) {
              return { success: true, result: 'No notes found.', data: { count: 0, notes: [] } };
            }
            const index = currentNotes.map((n: any, i: number) =>
              `${i + 1}. [${n.id}] "${n.title || '(untitled)'}" — ${new Date(n.timestamp).toLocaleDateString()} — ${(n.content || '').length} chars`
            ).join('\n');
            return {
              success: true,
              result: `${currentNotes.length} note(s) found (titles only — use read or read_all to get content):\n${index}`,
              data: {
                count: currentNotes.length,
                notes: currentNotes.map((n: any) => ({
                  id: n.id, title: n.title, timestamp: n.timestamp,
                  contentLength: (n.content || '').length,
                })),
              },
            };
          }

          // ── READ (specific note or array of notes) ────────────────────────
          if (action === 'read') {
            const targetIds = new Set<string>();
            if (Array.isArray(bulkIds)) bulkIds.forEach((id: string) => targetIds.add(id));
            if (noteId) targetIds.add(noteId);

            // Find by title keyword if no IDs given
            if (targetIds.size === 0 && title) {
              const kw = title.toLowerCase();
              for (const n of currentNotes) {
                if ((n.title || '').toLowerCase().includes(kw)) targetIds.add(n.id);
              }
            }

            if (targetIds.size === 0) {
              return { success: false, error: 'No note identified. Provide id, ids array, or title keyword.' };
            }

            const found = currentNotes.filter((n: any) => targetIds.has(n.id));
            if (found.length === 0) {
              return { success: false, error: 'Note(s) not found. Use list to see available IDs.' };
            }

            const rendered = found.map((n: any) =>
              `=== "${n.title || '(untitled)'}" [${n.id}] ===\n${n.content || '(empty)'}`
            ).join('\n\n');
            return {
              success: true,
              result: rendered,
              data: { count: found.length, notes: found },
            };
          }

          // ── READ ALL (only when user explicitly asks for all notes) ────────
          if (action === 'read_all') {
            if (currentNotes.length === 0) {
              return { success: true, result: 'No notes found.', data: { count: 0 } };
            }
            const rendered = currentNotes.map((n: any) =>
              `=== "${n.title || '(untitled)'}" [${n.id}] ===\n${n.content || '(empty)'}`
            ).join('\n\n---\n\n');
            return {
              success: true,
              result: `All ${currentNotes.length} note(s):\n\n${rendered}`,
              data: { count: currentNotes.length, notes: currentNotes },
            };
          }

          // ── CREATE (single or bulk) ───────────────────────────────────────
          if (action === 'create') {
            const toCreate: Array<{ title: string; content?: string }> = [];

            if (Array.isArray(bulkNotes) && bulkNotes.length > 0) {
              for (const n of bulkNotes) {
                if (n?.title?.trim()) toCreate.push(n);
              }
            }
            if (title?.trim()) {
              toCreate.push({ title: title.trim(), content: noteContent });
            }

            if (toCreate.length === 0) {
              return { success: false, error: 'Provide "title" for one note or "notes" array for bulk create.' };
            }

            const now = Date.now();
            const newNotes = toCreate.map((n, i) => ({
              id: (now + i).toString(),
              title: n.title.trim(),
              content: (n.content || '').trim(),
              timestamp: now + i,
              color: randomColor(),
            }));
            const updatedNotes = [...newNotes, ...currentNotes];
            await electronAPI.invoke('save-notes', updatedNotes);
            if (context.onNotesUpdated) context.onNotesUpdated(updatedNotes);
            addLog('success', `${newNotes.length} note(s) created.`);
            return {
              success: true,
              result: newNotes.length === 1
                ? `Note "${newNotes[0].title}" created.`
                : `${newNotes.length} notes created:\n` + newNotes.map(n => `  • "${n.title}"`).join('\n'),
              data: { created: newNotes },
            };
          }

          // ── UPDATE ────────────────────────────────────────────────────────
          if (action === 'update') {
            const noteIdx = noteId
              ? currentNotes.findIndex((n: any) => n.id === noteId)
              : currentNotes.findIndex((n: any) => (n.title || '').toLowerCase().includes((title || '').toLowerCase()));
            if (noteIdx === -1) return { success: false, error: 'Note not found. Use list to find the ID.' };
            const updatedNote = {
              ...currentNotes[noteIdx],
              ...(title ? { title: title.trim() } : {}),
              ...(noteContent !== undefined ? { content: noteContent.trim() } : {}),
            };
            const updatedNotes = [...currentNotes];
            updatedNotes[noteIdx] = updatedNote;
            await electronAPI.invoke('save-notes', updatedNotes);
            if (context.onNotesUpdated) context.onNotesUpdated(updatedNotes);
            addLog('success', `Note updated: "${updatedNote.title}"`);
            return { success: true, result: `Note "${updatedNote.title}" updated.`, data: updatedNote };
          }

          // ── DELETE (single or bulk by ids / title keyword) ────────────────
          if (action === 'delete') {
            const targetIds = new Set<string>();
            if (Array.isArray(bulkIds)) bulkIds.forEach((id: string) => targetIds.add(id));
            if (noteId) targetIds.add(noteId);

            // Match by title keyword if no IDs given
            if (targetIds.size === 0 && title) {
              const kw = title.toLowerCase();
              for (const n of currentNotes) {
                if ((n.title || '').toLowerCase().includes(kw)) targetIds.add(n.id);
              }
            }

            if (targetIds.size === 0) {
              return { success: false, error: 'No note identified. Provide id, ids array, or title keyword.' };
            }

            const deleted = currentNotes.filter((n: any) => targetIds.has(n.id)).map((n: any) => n.title || '(untitled)');
            const updatedNotes = currentNotes.filter((n: any) => !targetIds.has(n.id));
            await electronAPI.invoke('save-notes', updatedNotes);
            if (context.onNotesUpdated) context.onNotesUpdated(updatedNotes);
            addLog('success', `${deleted.length} note(s) deleted.`);
            return {
              success: true,
              result: deleted.length === 1
                ? `Note "${deleted[0]}" deleted.`
                : `${deleted.length} notes deleted:\n` + deleted.map((t: string) => `  • "${t}"`).join('\n'),
              data: { deleted },
            };
          }

          return { success: false, error: `Unknown action "${action}". Use: list, read, read_all, create, update, delete.` };
        } catch (e: any) {
          return { success: false, error: `Failed to manage notes: ${e.message}` };
        }
      }

      // ─────────────────────────────────────────────────────────────────────
      // SEND WHATSAPP
      // ─────────────────────────────────────────────────────────────────────
      case 'send_whatsapp': {
        const { contactName, message } = args;

        if (!contactName || !message) {
          return {
            success: false,
            error: 'contactName and message are both required.',
            errorCode: 'INVALID_ARGS',
            errorCategory: 'permanent',
            retryable: false,
          };
        }

        addLog('tool', `Sending WhatsApp message to: ${contactName}`);

        try {
          const result = await electronAPI.invoke('send-whatsapp-keyboard', {
            name: contactName,
            message,
          });

          if (result.success) {
            addLog('success', `WhatsApp message sent to ${contactName}`);
            return {
              success: true,
              result: `Message successfully sent to ${contactName} on WhatsApp.`,
              method: result.method || 'keyboard_automation',
            };
          }

          addLog('error', `WhatsApp send failed: ${result.error}`);
          return {
            success: false,
            error: result.error || 'WhatsApp automation failed.',
            errorCode: 'UNKNOWN_ERROR',
            errorCategory: 'transient',
            retryable: false,
            retrySuggestion: 'Make sure WhatsApp Desktop is installed and the contact name matches exactly.',
            diagnostics: { stdout: result.stdout, stderr: result.stderr },
          };
        } catch (err: any) {
          addLog('error', `WhatsApp tool crashed: ${err.message}`);
          return {
            success: false,
            error: `WhatsApp automation crashed: ${err.message}`,
            errorCode: 'UNKNOWN_ERROR',
            errorCategory: 'transient',
            retryable: false,
            retrySuggestion: 'Make sure WhatsApp Desktop is installed. Run: npm install @jitsi/robotjs if missing.',
          };
        }
      }

      default:
        return {
          success: false,
          error: `Tool ${toolName} not handled by OrchestrationExecutor`,
        };
    }
  },
};
