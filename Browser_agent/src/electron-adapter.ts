import { BrowserAgentBackend } from "./agent-backend";
import type { AgentConfig } from "./types";

export function createAgent(config: AgentConfig): BrowserAgentBackend {
  return new BrowserAgentBackend(config);
}
