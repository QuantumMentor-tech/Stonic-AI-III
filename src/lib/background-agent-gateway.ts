export type AgentRunTerminalStatus = 'completed' | 'failed' | 'cancelled';
export type AgentRunStatus = 'running' | AgentRunTerminalStatus;
export type AgentRunSource = 'voice_delegation';
const MAX_RECENT_EVENTS = 12;

export interface AgentRunProgressEvent {
  timestamp: number;
  status: AgentRunStatus;
  summary: string;
  detail?: string;
}

export interface ActiveBackgroundRun {
  runId: string;
  source: AgentRunSource;
  taskLabel: string;
  startedAt: number;
  updatedAt?: number;
  status: AgentRunStatus;
  summary?: string;
  detail?: string;
  parentContext?: string;
  error?: string;
  originalTask?: string;
  taskContext?: string;
  correctionHistory?: string[];
  recentEvents?: AgentRunProgressEvent[];
  latestProgress?: AgentRunProgressEvent;
  restartOfRunId?: string;
}

export interface AgentRunLifecycleEvent {
  type:
    | 'agent_run_started'
    | 'agent_run_updated'
    | 'agent_run_completed'
    | 'agent_run_failed'
    | 'agent_run_cancelled'
    | 'agent_runs_synced';
  run?: ActiveBackgroundRun;
  runs?: ActiveBackgroundRun[];
  requestedAt?: number;
}

type AgentRunListener = (event: AgentRunLifecycleEvent) => void;

const activeRuns = new Map<string, ActiveBackgroundRun>();
const listeners = new Set<AgentRunListener>();

const clampRecentEvents = (events: AgentRunProgressEvent[] = []) =>
  events.slice(-MAX_RECENT_EVENTS);

const createProgressEvent = (
  run: Partial<ActiveBackgroundRun>,
  status: AgentRunStatus,
  fallbackSummary: string
): AgentRunProgressEvent => ({
  timestamp: run.updatedAt || Date.now(),
  status,
  summary: run.summary || fallbackSummary,
  detail: run.detail,
});

const mergeRecentEvents = (
  events: AgentRunProgressEvent[] | undefined,
  nextEvent?: AgentRunProgressEvent
) => {
  const nextEvents = [...(events || [])];
  if (nextEvent) {
    const lastEvent = nextEvents[nextEvents.length - 1];
    if (
      lastEvent &&
      lastEvent.status === nextEvent.status &&
      lastEvent.summary === nextEvent.summary &&
      (lastEvent.detail || '') === (nextEvent.detail || '')
    ) {
      nextEvents[nextEvents.length - 1] = nextEvent;
    } else {
      nextEvents.push(nextEvent);
    }
  }
  return clampRecentEvents(nextEvents);
};

const emit = (event: AgentRunLifecycleEvent) => {
  listeners.forEach((listener) => {
    try {
      listener(event);
    } catch (error) {
      console.error('[BackgroundAgentGateway] Listener failed:', error);
    }
  });
};

const emitSync = () => {
  emit({
    type: 'agent_runs_synced',
    runs: getActiveAgentRunsSnapshot(),
    requestedAt: Date.now(),
  });
};

const createTerminalRun = (
  runId: string,
  status: AgentRunTerminalStatus,
  patch?: Partial<ActiveBackgroundRun>
): ActiveBackgroundRun => {
  const existing = activeRuns.get(runId);
  const summary =
    patch?.summary ||
    existing?.summary ||
    (status === 'completed'
      ? 'Task completed.'
      : status === 'failed'
        ? 'Task failed.'
        : 'Task cancelled.');
  const detail = patch?.detail ?? existing?.detail;
  const parentContext = patch?.parentContext ?? existing?.parentContext;
  const updatedAt = patch?.updatedAt || Date.now();
  const baseRun: ActiveBackgroundRun = {
    runId,
    source: patch?.source || existing?.source || 'voice_delegation',
    taskLabel: patch?.taskLabel || existing?.taskLabel || 'Background task',
    startedAt: patch?.startedAt || existing?.startedAt || Date.now(),
    updatedAt,
    status,
    summary,
    detail,
    parentContext,
    error: patch?.error || existing?.error,
    originalTask: patch?.originalTask || existing?.originalTask,
    taskContext: patch?.taskContext || existing?.taskContext,
    correctionHistory: patch?.correctionHistory || existing?.correctionHistory,
    restartOfRunId: patch?.restartOfRunId || existing?.restartOfRunId,
  };
  const nextEvent = createProgressEvent(baseRun, status, summary);
  return {
    ...baseRun,
    recentEvents: mergeRecentEvents(patch?.recentEvents || existing?.recentEvents, nextEvent),
    latestProgress: nextEvent,
  };
};

export const subscribeToAgentRuns = (listener: AgentRunListener) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const getActiveAgentRunsSnapshot = (source?: AgentRunSource): ActiveBackgroundRun[] => {
  const runs = Array.from(activeRuns.values()).sort((a, b) => a.startedAt - b.startedAt);
  return source ? runs.filter((run) => run.source === source) : runs;
};

export const getActiveAgentRunById = (runId: string, source?: AgentRunSource): ActiveBackgroundRun | null => {
  const run = activeRuns.get(runId) || null;
  if (!run) return null;
  return source && run.source !== source ? null : run;
};

export const getLatestActiveAgentRun = (source?: AgentRunSource): ActiveBackgroundRun | null => {
  const runs = getActiveAgentRunsSnapshot(source);
  return runs.length > 0 ? runs[runs.length - 1] : null;
};

export const startAgentRun = (
  run: Omit<ActiveBackgroundRun, 'status'> & { status?: 'running' }
) => {
  const updatedAt = run.updatedAt || Date.now();
  const nextEvent = createProgressEvent(
    { ...run, updatedAt },
    'running',
    run.summary || 'Task started.'
  );
  const nextRun: ActiveBackgroundRun = {
    ...run,
    updatedAt,
    status: 'running',
    recentEvents: mergeRecentEvents(run.recentEvents, nextEvent),
    latestProgress: nextEvent,
  };
  activeRuns.set(nextRun.runId, nextRun);
  emit({ type: 'agent_run_started', run: nextRun });
  emitSync();
  return nextRun;
};

export const completeAgentRun = (runId: string, patch?: Partial<ActiveBackgroundRun>) => {
  const run = createTerminalRun(runId, 'completed', patch);
  activeRuns.delete(runId);
  emit({ type: 'agent_run_completed', run });
  emitSync();
  return run;
};

export const failAgentRun = (runId: string, patch?: Partial<ActiveBackgroundRun>) => {
  const run = createTerminalRun(runId, 'failed', patch);
  activeRuns.delete(runId);
  emit({ type: 'agent_run_failed', run });
  emitSync();
  return run;
};

export const cancelAgentRun = (runId: string, patch?: Partial<ActiveBackgroundRun>) => {
  const run = createTerminalRun(runId, 'cancelled', patch);
  activeRuns.delete(runId);
  emit({ type: 'agent_run_cancelled', run });
  emitSync();
  return run;
};

export const updateActiveAgentRun = (runId: string, patch?: Partial<ActiveBackgroundRun>) => {
  const existing = activeRuns.get(runId);
  if (!existing) return null;

  const updatedAt = patch?.updatedAt || Date.now();
  const run: ActiveBackgroundRun = {
    ...existing,
    ...patch,
    updatedAt,
  };

  const shouldAppendEvent =
    Boolean(patch?.summary !== undefined || patch?.detail !== undefined) &&
    (
      (patch?.summary !== undefined && patch.summary !== existing.summary) ||
      (patch?.detail !== undefined && patch.detail !== existing.detail)
    );

  if (shouldAppendEvent) {
    const nextEvent = createProgressEvent(run, run.status, run.summary || 'Task update');
    run.recentEvents = mergeRecentEvents(run.recentEvents || existing.recentEvents, nextEvent);
    run.latestProgress = nextEvent;
  } else if (!run.recentEvents && existing.recentEvents) {
    run.recentEvents = existing.recentEvents;
  }

  if (!run.latestProgress && existing.latestProgress) {
    run.latestProgress = existing.latestProgress;
  }

  activeRuns.set(runId, run);
  emit({ type: 'agent_run_updated', run });
  emitSync();
  return run;
};

export const requestActiveRunsSync = () => {
  emitSync();
};
