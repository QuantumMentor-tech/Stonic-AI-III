import OpenAI from "openai";

import { BrowserEngine } from "./browser-engine";
import { BrowserTools } from "./browser-tools";
import { DesktopTools } from "./desktop-tools";
import { getAllToolDefinitions } from "./tool-definitions";
import type { AgentBackend, AgentConfig, AgentEvent, AgentListener, ToolResult } from "./types";

export const DEFAULT_MODEL = "kimi-k2.5";
export const DEFAULT_BASE_URL = "https://api.moonshot.ai/v1";
export const MAX_ITERATIONS = 100;
export const MAX_CONTEXT_MESSAGES = 80;

export const SYSTEM_PROMPT = `You are a powerful browser automation agent. You control a real Chromium browser and can interact with any website like a human.

## Your Capabilities
You have 30+ browser tools available including: navigate, click, type, press, hover, drag, select, fill forms, scroll, take snapshots, screenshots, manage tabs, execute JavaScript, download/upload files, handle dialogs, manage cookies/storage, emulate devices, and more.

## How to Work
1. ALWAYS take a snapshot first to understand the page structure before interacting
2. Use element refs from snapshots (e.g. 'e5', 'e12') to interact with elements
3. If a ref doesn't work, take a fresh snapshot - refs change when the page updates
4. Be patient - web pages take time to load, use wait_for when needed
5. For complex tasks, break them into small steps and verify each step

## Rules
- Always verify your actions by taking snapshots after important interactions
- If an action fails, try alternative approaches (different selector, wait and retry)
- Handle errors gracefully - pages may have popups, cookie banners, or CAPTCHAs
- If the browser window is closed, terminated, or no longer available, relaunch the browser immediately and continue the task instead of getting stuck.
- For long tasks, keep working step by step without stopping
- Report your progress and findings clearly to the user
- When typing in search boxes, often you need to press Enter to submit

## Output Format
Think step by step about what to do, then call the appropriate tool. After the tool result, verify and continue.`;

export class BrowserAgentBackend implements AgentBackend {
  private readonly client: OpenAI;
  readonly engine: BrowserEngine;
  readonly tools: BrowserTools;
  readonly desktopTools: DesktopTools;
  readonly toolDefinitions = getAllToolDefinitions();

  private listeners = new Set<AgentListener>();
  private messages: any[] = [];
  private isRunning = false;
  private stopRequested = false;
  private iterationCount = 0;
  private recentActions: string[] = [];
  private readonly maxRepeatedActions = 5;

  constructor(private readonly config: AgentConfig) {
    this.client = new OpenAI({
      apiKey: config.apiKey,
      baseURL: config.baseUrl ?? DEFAULT_BASE_URL
    });
    this.engine = new BrowserEngine({
      headless: config.headless ?? false,
      userDataDir: config.userDataDir,
      downloadsDir: config.downloadsDir,
      screenshotsDir: config.screenshotsDir
    });
    this.tools = new BrowserTools(this.engine);
    this.desktopTools = new DesktopTools();
  }

  async initialize(): Promise<ToolResult> {
    const result = await this.engine.launch();
    this.messages = [{ role: "system", content: SYSTEM_PROMPT }];
    this.emit({ type: "status", status: "initialized", data: result });
    return result;
  }

  async runTask(task: string): Promise<string> {
    this.isRunning = true;
    this.stopRequested = false;
    this.iterationCount = 0;
    this.recentActions = [];
    this.messages.push({ role: "user", content: task });

    let finalResponse = "";

    try {
      while (this.iterationCount < MAX_ITERATIONS && !this.stopRequested) {
        this.iterationCount += 1;
        compactMessages(this.messages);

        this.emit({
          type: "thinking",
          message: `Thinking... (step ${this.iterationCount})`
        });

        let response: any;
        try {
          response = await this.client.chat.completions.create({
            model: this.config.model ?? DEFAULT_MODEL,
            messages: this.messages,
            tools: this.toolDefinitions as any,
            tool_choice: "auto",
            temperature: 1.0,
            max_tokens: 16384
          });
        } catch (error: any) {
          const errorMessage = `LLM API Error: ${String(error?.message ?? error)}`;
          this.emit({ type: "message", message: errorMessage });
          if (String(error?.message ?? error).toLowerCase().includes("rate_limit") || String(error?.message ?? error).includes("429")) {
            this.emit({ type: "message", message: "Rate limited, 5 seconds wait..." });
            await new Promise((resolve) => setTimeout(resolve, 5000));
            continue;
          }
          finalResponse = errorMessage;
          break;
        }

        const choice = response.choices[0];
        const message = choice.message;
        const reasoningContent =
          typeof (message as any).reasoning_content === "string"
            ? (message as any).reasoning_content
            : "";

        this.messages.push({
          role: "assistant",
          content: message.content ?? "",
          ...(message.tool_calls ? { reasoning_content: reasoningContent } : {}),
          ...(message.tool_calls ? { tool_calls: message.tool_calls } : {})
        });

        if (message.tool_calls?.length) {
          for (const toolCall of message.tool_calls) {
            if (this.stopRequested) {
              break;
            }

            const toolName = toolCall.function.name;
            let toolArgs: Record<string, any> = {};
            try {
              toolArgs = JSON.parse(toolCall.function.arguments || "{}");
            } catch {
              toolArgs = {};
            }

            this.emit({ type: "action", toolName, toolArgs });

            const actionSignature = `${toolName}:${JSON.stringify(toolArgs)}`;
            if (detectLoop(this.recentActions, actionSignature, this.maxRepeatedActions)) {
              const errorPayload = {
                ok: false,
                error: "You are repeating the same action. Try a different approach or take a new snapshot to see the current state."
              };
              this.messages.push({
                role: "tool",
                tool_call_id: toolCall.id,
                content: JSON.stringify(errorPayload)
              });
              this.emit({ type: "message", message: "Repeated action detected. Taking a different approach..." });
              continue;
            }

            const toolResult = await this.executeTool(toolName, toolArgs);
            this.emit({ type: "result", toolName, result: toolResult });

            let resultString = JSON.stringify(toolResult);
            if (resultString.length > 15000) {
              resultString = `${resultString.slice(0, 15000)}\n..."TRUNCATED"`;
            }

            this.messages.push({
              role: "tool",
              tool_call_id: toolCall.id,
              content: resultString
            });
          }
        } else if (message.content) {
          finalResponse = message.content || reasoningContent;
          this.emit({ type: "message", message: finalResponse });
          if (choice.finish_reason === "stop") {
            break;
          }
        } else if (reasoningContent) {
          finalResponse = reasoningContent;
          this.emit({ type: "message", message: reasoningContent });
          if (choice.finish_reason === "stop") {
            break;
          }
        } else {
          break;
        }
      }
    } catch (error: any) {
      finalResponse = `Error: ${String(error?.message ?? error)}`;
    } finally {
      this.isRunning = false;
      this.emit({ type: "status", status: "idle" });
    }

    return finalResponse;
  }

  async stop(): Promise<void> {
    this.stopRequested = true;
    this.emit({ type: "status", status: "stop_requested" });
  }

  async shutdown(): Promise<ToolResult> {
    this.stopRequested = true;
    const result = await this.engine.close();
    this.emit({ type: "status", status: "shutdown", data: result });
    return result;
  }

  async getStatus(): Promise<ToolResult> {
    return this.engine.status();
  }

  subscribe(listener: AgentListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private async executeTool(name: string, args: Record<string, any>): Promise<ToolResult> {
    try {
      const desktopTool = (this.desktopTools as any)[name];
      if (typeof desktopTool === "function") {
        return await desktopTool.call(this.desktopTools, args);
      }

      const browserTool = (this.tools as any)[name];
      if (typeof browserTool === "function") {
        return await browserTool.call(this.tools, args);
      }

      return { ok: false, error: `Unknown tool: ${name}` };
    } catch (error: any) {
      return { ok: false, error: `Tool execution error: ${String(error?.message ?? error)}` };
    }
  }

  private emit(event: any): void {
    const enriched = { ...event, timestamp: new Date().toISOString() } as AgentEvent;
    for (const listener of this.listeners) {
      listener(enriched);
    }
  }
}

export function compactMessages(messages: any[]): void {
  if (messages.length <= MAX_CONTEXT_MESSAGES) {
    return;
  }

  const keepCount = Math.floor(MAX_CONTEXT_MESSAGES / 2);
  const systemMessages = messages.filter((message) => message.role === "system");
  const recentMessages = messages.slice(-keepCount);
  const removedCount = messages.length - systemMessages.length - keepCount;

  messages.splice(
    0,
    messages.length,
    ...systemMessages,
    ...(removedCount > 0
      ? [
          {
            role: "system",
            content: `[Context compacted: ${removedCount} older messages removed to save context space. Recent conversation preserved.]`
          }
        ]
      : []),
    ...recentMessages
  );
}

export function detectLoop(recentActions: string[], actionSignature: string, maxRepeatedActions: number): boolean {
  recentActions.push(actionSignature);
  if (recentActions.length > 10) {
    recentActions.splice(0, recentActions.length - 10);
  }
  if (recentActions.length >= maxRepeatedActions) {
    const lastActions = recentActions.slice(-maxRepeatedActions);
    if (new Set(lastActions).size === 1) {
      recentActions.length = 0;
      return true;
    }
  }
  return false;
}
