
export interface ToolTrace {
    name: string;
    outcome: string;
    durationMs: number;
    success: boolean;
}

export type MessageStepType = 'thinking' | 'response' | 'action' | 'status';

export interface MessageStep {
    id: string;
    type: MessageStepType;
    content: string;              // thinking text, response text, or status label
    timestamp: number;
    // Action-specific fields
    toolName?: string;
    toolArgs?: any;
    toolTrace?: ToolTrace;
    isActive?: boolean;           // currently executing?
}

export interface Message {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  thought?: string;
  content?: any;
  timestamp: number;
  isStreaming?: boolean;
  isHidden?: boolean; // Controls UI visibility manually
  
  // Step-by-step sequential execution phases
  steps?: MessageStep[];

  // Advanced History Properties (legacy, backward compat)
  thoughtParts?: any[];
  toolCalls?: any[];
  toolTraces?: ToolTrace[];
  functionResponse?: any;
  attachments?: any[];
  source?: 'voice' | 'chat';
}

export interface Chat {
  id: string;
  title: string;
  messages: Message[];
  timestamp: number;
  model: string;
}

export enum ConnectionStatus {
  DISCONNECTED = 'DISCONNECTED',
  CONNECTING = 'CONNECTING',
  CONNECTED = 'CONNECTED',
  ERROR = 'ERROR'
}

export interface AudioConfig {
  inputSampleRate: number;
  outputSampleRate: number;
}
