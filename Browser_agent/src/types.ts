export type ToolDefinition = {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, any>;
  };
};

export type ToolResult = Record<string, any>;

export type AgentConfig = {
  apiKey: string;
  baseUrl?: string;
  model?: string;
  headless?: boolean;
  userDataDir?: string;
  downloadsDir?: string;
  screenshotsDir?: string;
};

export type AgentEvent =
  | {
      type: "thinking";
      timestamp: string;
      message: string;
    }
  | {
      type: "action";
      timestamp: string;
      toolName: string;
      toolArgs: Record<string, any>;
    }
  | {
      type: "result";
      timestamp: string;
      toolName: string;
      result: ToolResult;
    }
  | {
      type: "message";
      timestamp: string;
      message: string;
    }
  | {
      type: "status";
      timestamp: string;
      status: string;
      data?: Record<string, any>;
    };

export type AgentListener = (event: AgentEvent) => void;

export type AgentBackend = {
  initialize(): Promise<ToolResult>;
  runTask(task: string): Promise<string>;
  stop(): Promise<void>;
  shutdown(): Promise<ToolResult>;
  getStatus(): Promise<ToolResult>;
  subscribe(listener: AgentListener): () => void;
};

export type RoleRef = {
  role: string;
  name?: string;
  nth?: number;
};

export type SnapshotResult = {
  snapshot: string;
  refs: Record<string, RoleRef>;
  stats: {
    lines: number;
    chars: number;
    refs: number;
    interactive: number;
  };
};

export type BrowserStatus = {
  running: boolean;
  headless?: boolean;
  pages?: Array<{ url: string; title: string }>;
  activePage?: string | null;
};
