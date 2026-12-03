import type { Dispatch, SetStateAction } from 'react';
import { executeDelegation } from '../hooks/executeDelegation';
import type { Message } from '../types';
import type { DelegationDispatchResult } from '../types/gemini-live';
import { CHILD_AGENT_MODEL, CHILD_AGENT_MODEL_ID } from '../config/models-config';
import type { SupportedChatProvider } from '../hooks/text-agent/types';
import {
  ActiveBackgroundRun,
  cancelAgentRun,
  completeAgentRun,
  failAgentRun,
  getActiveAgentRunById,
  getActiveAgentRunsSnapshot,
  getLatestActiveAgentRun,
  requestActiveRunsSync,
  startAgentRun,
} from './background-agent-gateway';

type AccessResult = {
  isAllowed: boolean;
  reason?: 'blocked' | 'expired' | 'limit_reached' | 'pending';
};

type RuntimeLogger = (
  type: 'info' | 'success' | 'error' | 'warning' | 'tool',
  message: string,
  details?: any
) => void;

type VoiceDelegationRuntime = {
  checkTextAccess: () => Promise<AccessResult>;
  getUserProfile: () => any;
  getMarkdownNotesPath: () => string;
  getMemories: () => any[];
  getThinkingEnabled: () => boolean;
  getChildAgentModelId: () => string;
  getChildAgentProvider: () => SupportedChatProvider;
  getSetMessages: () => Dispatch<SetStateAction<Message[]>>;
  getAddLog: () => RuntimeLogger;
  onImageGenerated?: (url: string) => void;
  onDiagramGenerated?: (html: string) => void;
  onDashboardUpdated?: (data: any) => void;
  onNotesUpdated?: (notes: any[]) => void;
  onTasksUpdated?: (tasks: any[]) => void;
  onMemoriesUpdated?: (memories: any[]) => void;
  onYouTubePlay?: (videoId: string) => void;
};

type StartVoiceDelegationArgs = {
  taskDescription: string;
  taskContext?: string;
  priority?: 'normal' | 'urgent';
  source?: 'voice_delegation' | 'direct_text';
  correctionHistory?: string[];
  restartOfRunId?: string;
};

export type StopVoiceDelegationResult = {
  success: boolean;
  run?: ActiveBackgroundRun | null;
  message: string;
};

export type RestartVoiceDelegationResult = {
  success: boolean;
  previousRun?: ActiveBackgroundRun | null;
  dispatchResult?: DelegationDispatchResult | 'ERROR_LIMIT_REACHED' | 'ERROR_ACCESS_DENIED' | null;
  message: string;
};

const MAX_CONCURRENT_VOICE_DELEGATIONS = 2;

const normalizeDelegationFingerprint = (task: string) =>
  task
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
    .slice(0, 600);

const buildTaskFingerprint = (taskDescription: string, taskContext?: string) =>
  normalizeDelegationFingerprint(`${taskDescription}\n${taskContext || ''}`);

const controllerMap = new Map<string, { controller: AbortController; taskLabel: string; startedAt: number }>();
const taskLocks = new Map<string, { runId: string; startedAt: number; taskLabel: string }>();
const runFingerprints = new Map<string, string>();

let runtimeConfig: VoiceDelegationRuntime | null = null;

const getRuntime = (): VoiceDelegationRuntime => {
  if (!runtimeConfig) {
    throw new Error('Voice delegation manager is not configured.');
  }
  return runtimeConfig;
};

const releaseDelegationLock = (fingerprint: string, runId: string) => {
  const existing = taskLocks.get(fingerprint);
  if (existing?.runId === runId) {
    taskLocks.delete(fingerprint);
  }
  const mappedFingerprint = runFingerprints.get(runId);
  if (mappedFingerprint === fingerprint) {
    runFingerprints.delete(runId);
  }
};

const releaseDelegationLockByRunId = (runId: string) => {
  const fingerprint = runFingerprints.get(runId);
  if (!fingerprint) return;
  releaseDelegationLock(fingerprint, runId);
};

const getReservedRunIds = () => {
  const reservedRunIds = new Set(getActiveAgentRunsSnapshot('voice_delegation').map((run) => run.runId));
  taskLocks.forEach((entry) => reservedRunIds.add(entry.runId));
  return reservedRunIds;
};

export const configureVoiceDelegationManager = (config: VoiceDelegationRuntime) => {
  runtimeConfig = config;
};

export const clearVoiceDelegationManager = () => {
  controllerMap.forEach(({ controller }) => controller.abort());
  controllerMap.clear();
  taskLocks.clear();
  runFingerprints.clear();
  runtimeConfig = null;
};

export const listVoiceDelegationTasks = () => getActiveAgentRunsSnapshot('voice_delegation');

export const inspectVoiceDelegationTask = (runId: string) =>
  getActiveAgentRunById(runId, 'voice_delegation');

export const stopVoiceDelegationTask = (runId?: string): StopVoiceDelegationResult => {
  const targetRun = runId
    ? getActiveAgentRunById(runId, 'voice_delegation')
    : getLatestActiveAgentRun('voice_delegation');

  if (!targetRun) {
    return {
      success: false,
      run: null,
      message: runId
        ? `No active background task found for run ID ${runId}.`
        : 'No active background task is currently running.',
    };
  }

  const activeController = controllerMap.get(targetRun.runId);
  if (activeController) {
    activeController.controller.abort();
    controllerMap.delete(targetRun.runId);
  }

  releaseDelegationLockByRunId(targetRun.runId);

  cancelAgentRun(targetRun.runId, {
    source: targetRun.source,
    taskLabel: targetRun.taskLabel,
    startedAt: targetRun.startedAt,
    originalTask: targetRun.originalTask,
    taskContext: targetRun.taskContext,
    correctionHistory: targetRun.correctionHistory,
    restartOfRunId: targetRun.restartOfRunId,
    summary: 'Task cancelled.',
    detail: 'Background worker stopped before completion.',
  });

  return {
    success: true,
    run: targetRun,
    message: `Stopped background task ${targetRun.runId}.`,
  };
};

export const startVoiceDelegationTask = async (
  args: StartVoiceDelegationArgs
): Promise<DelegationDispatchResult | 'ERROR_LIMIT_REACHED' | 'ERROR_ACCESS_DENIED' | null> => {
  const {
    taskDescription,
    taskContext,
    priority = 'normal',
    source = 'voice_delegation',
    correctionHistory = [],
    restartOfRunId,
  } = args;

  const runtime = getRuntime();
  const addLog = runtime.getAddLog();
  const taskLabel = taskDescription.replace(/\s+/g, ' ').trim().slice(0, 80) || 'Background task';
  const fingerprint = buildTaskFingerprint(taskDescription, taskContext);
  const existingLock = taskLocks.get(fingerprint);

  if (existingLock) {
    addLog('warning', `[Delegation] Duplicate task suppressed. Reusing ${existingLock.runId}.`, {
      taskLabel: existingLock.taskLabel,
    });
    return {
      accepted: false,
      reason: 'duplicate',
      runId: existingLock.runId,
      startedAt: existingLock.startedAt,
      message: `This background task is already running with run ID ${existingLock.runId}. It is still in progress, so do not launch it again.`,
    };
  }

  const reservedRunIds = getReservedRunIds();
  if (reservedRunIds.size >= MAX_CONCURRENT_VOICE_DELEGATIONS) {
    const activeRunIds = Array.from(reservedRunIds);
    addLog('warning', `[Delegation] Safety limit reached (${reservedRunIds.size}/${MAX_CONCURRENT_VOICE_DELEGATIONS}). New task blocked.`, {
      activeRunIds,
    });
    return {
      accepted: false,
      reason: 'busy',
      activeRunIds,
      message: `Background supervisor already has ${reservedRunIds.size} active task(s), which is the safe limit. The current work is still running.`,
    };
  }

  const runId = `voice-run-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const startedAt = Date.now();
  taskLocks.set(fingerprint, { runId, startedAt, taskLabel });
  runFingerprints.set(runId, fingerprint);

  try {
    const access = await runtime.checkTextAccess();
    if (!access.isAllowed) {
      releaseDelegationLock(fingerprint, runId);
      if (access.reason === 'limit_reached') {
        return 'ERROR_LIMIT_REACHED';
      }
      return 'ERROR_ACCESS_DENIED';
    }

    const controller = new AbortController();
    controllerMap.set(runId, { controller, taskLabel, startedAt });
    const delegationModelId = runtime.getChildAgentModelId() || CHILD_AGENT_MODEL_ID;
    const delegationModelProvider = runtime.getChildAgentProvider() || CHILD_AGENT_MODEL.provider;

    startAgentRun({
      runId,
      source: 'voice_delegation',
      taskLabel,
      startedAt,
      updatedAt: startedAt,
      summary: 'Background task is starting.',
      detail: restartOfRunId
        ? `Parent supervisor restarted this task from ${restartOfRunId}.`
        : 'Parent supervisor is preparing an isolated worker session.',
      originalTask: taskDescription,
      taskContext,
      correctionHistory,
      restartOfRunId,
    });

    void executeDelegation({
      runId,
      source: 'voice_delegation',
      taskDescription,
      taskContext,
      modelId: delegationModelId,
      modelProvider: delegationModelProvider,
      userProfile: runtime.getUserProfile(),
      markdownNotesPath: runtime.getMarkdownNotesPath(),
      memories: runtime.getMemories(),
      thinkingEnabled: runtime.getThinkingEnabled(),
      addLog,
      setMessages: runtime.getSetMessages(),
      onImageGenerated: runtime.onImageGenerated,
      onDiagramGenerated: runtime.onDiagramGenerated,
      onDashboardUpdated: runtime.onDashboardUpdated,
      onNotesUpdated: runtime.onNotesUpdated,
      onTasksUpdated: runtime.onTasksUpdated,
      onMemoriesUpdated: runtime.onMemoriesUpdated,
      onYouTubePlay: runtime.onYouTubePlay,
      signal: controller.signal,
      isCancelled: () => controller.signal.aborted,
    }).then((result) => {
      const isStillActive = Boolean(getActiveAgentRunById(runId, 'voice_delegation'));
      if (!isStillActive) return;

      const activeRun = getActiveAgentRunById(runId, 'voice_delegation');
      const activeCorrectionHistory = activeRun?.correctionHistory || correctionHistory;

      if (result.error === 'DELEGATION_CANCELLED' || controller.signal.aborted) {
        cancelAgentRun(runId, {
          source: 'voice_delegation',
          taskLabel,
          startedAt,
          originalTask: taskDescription,
          taskContext,
          correctionHistory: activeCorrectionHistory,
          restartOfRunId,
          summary: 'Task cancelled.',
          detail: 'Background worker stopped before completion.',
          parentContext: 'Background worker stopped before completion.',
        });
        return;
      }

      if (result.success) {
        completeAgentRun(runId, {
          source: 'voice_delegation',
          taskLabel,
          startedAt,
          originalTask: taskDescription,
          taskContext,
          correctionHistory: activeCorrectionHistory,
          restartOfRunId,
          summary: result.summary,
          detail: result.details.slice(0, 140),
          parentContext: result.parentContext || result.details,
        });
        return;
      }

      failAgentRun(runId, {
        source: 'voice_delegation',
        taskLabel,
        startedAt,
        originalTask: taskDescription,
        taskContext,
        correctionHistory: activeCorrectionHistory,
        restartOfRunId,
        summary: result.summary,
        detail: result.details.slice(0, 140),
        parentContext: result.parentContext || result.details,
        error: result.error || result.details,
      });
    }).catch((error: any) => {
      const isStillActive = Boolean(getActiveAgentRunById(runId, 'voice_delegation'));
      if (!isStillActive) return;

      if (controller.signal.aborted || error?.code === 'DELEGATION_CANCELLED' || error?.message === 'DELEGATION_CANCELLED') {
        cancelAgentRun(runId, {
          source: 'voice_delegation',
          taskLabel,
          startedAt,
          originalTask: taskDescription,
          taskContext,
          correctionHistory,
          restartOfRunId,
          summary: 'Task cancelled.',
          detail: 'Background worker stopped before completion.',
          parentContext: 'Background worker stopped before completion.',
        });
        return;
      }

      failAgentRun(runId, {
        source: 'voice_delegation',
        taskLabel,
        startedAt,
        originalTask: taskDescription,
        taskContext,
        correctionHistory,
        restartOfRunId,
        summary: `Task failed: ${error?.message || 'Unknown error'}`,
        detail: String(error?.message || 'Unknown error').slice(0, 140),
        parentContext: String(error?.message || 'Unknown error'),
        error: error?.message || 'Unknown error',
      });
    }).finally(() => {
      controllerMap.delete(runId);
      releaseDelegationLock(fingerprint, runId);
    });

    requestActiveRunsSync();
    return { accepted: true, runId, startedAt };
  } catch (error) {
    releaseDelegationLock(fingerprint, runId);
    throw error;
  }
};

export const restartVoiceDelegationTask = async (
  runId: string,
  correctionContext: string,
  priority: 'normal' | 'urgent' = 'normal'
): Promise<RestartVoiceDelegationResult> => {
  const targetRun = getActiveAgentRunById(runId, 'voice_delegation');
  if (!targetRun) {
    return {
      success: false,
      previousRun: null,
      message: `No active background task found for run ID ${runId}.`,
    };
  }

  const stopResult = stopVoiceDelegationTask(runId);
  if (!stopResult.success) {
    return {
      success: false,
      previousRun: targetRun,
      message: stopResult.message,
    };
  }

  const trimmedCorrection = correctionContext.trim();
  const correctionBlock = trimmedCorrection ? `Parent correction: ${trimmedCorrection}` : 'Parent correction: Refocus the task and use a different approach.';
  const nextTaskContext = [targetRun.taskContext?.trim(), correctionBlock].filter(Boolean).join('\n\n');
  const nextCorrectionHistory = [...(targetRun.correctionHistory || []), trimmedCorrection || 'Refocus the task and use a different approach.'];

  const dispatchResult = await startVoiceDelegationTask({
    taskDescription: targetRun.originalTask || targetRun.taskLabel,
    taskContext: nextTaskContext,
    priority,
    source: 'voice_delegation',
    correctionHistory: nextCorrectionHistory,
    restartOfRunId: targetRun.runId,
  });

  return {
    success: Boolean(dispatchResult && typeof dispatchResult === 'object'),
    previousRun: targetRun,
    dispatchResult,
    message:
      dispatchResult && typeof dispatchResult === 'object' && dispatchResult.accepted
        ? `Restarted ${targetRun.runId} with updated parent guidance.`
        : `Stopped ${targetRun.runId}. A replacement run could not be started immediately.`,
  };
};
