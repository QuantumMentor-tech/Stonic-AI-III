import "dotenv/config";

import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";

import { BrowserAgentBackend } from "./agent-backend";
import type { AgentConfig, AgentEvent, ToolResult } from "./types";

function printBanner(): void {
  console.log("==========================================================");
  console.log("           AI Browser Agent - TypeScript Edition");
  console.log("      Powered by Moonshot Kimi K2.5 + Playwright");
  console.log("==========================================================");
  console.log("Tools: 35+ Browser & PC Automation tools");
  console.log("Model: Kimi K2.5 (Moonshot AI)");
  console.log("Engine: Playwright + Chromium");
  console.log("Commands: Type your task or /help for commands");
  console.log();
}

function printHelp(): void {
  console.log("Commands");
  console.log("  /help        Show this help message");
  console.log("  /status      Browser status check");
  console.log("  /tabs        List all open tabs");
  console.log("  /screenshot  Take screenshot of current page");
  console.log("  /stop        Stop current task");
  console.log("  /headless    Toggle headless mode and restart browser");
  console.log("  /clear       Clear conversation history");
  console.log("  /quit        Exit the agent");
  console.log();
}

class TerminalUI {
  private agent: BrowserAgentBackend | null = null;
  private rl = readline.createInterface({ input, output });
  private config: AgentConfig;

  constructor() {
    const apiKey = process.env.MOONSHOT_API_KEY;
    if (!apiKey) {
      throw new Error("MOONSHOT_API_KEY not found in .env");
    }

    this.config = {
      apiKey,
      headless: false
    };
  }

  async run(): Promise<void> {
    printBanner();
    await this.initializeAgent();

    while (true) {
      try {
        console.log("-".repeat(50));
        const userInput = (await this.rl.question("You > ")).trim();
        if (!userInput) {
          continue;
        }

        if (userInput.startsWith("/")) {
          const shouldContinue = await this.handleCommand(userInput);
          if (!shouldContinue) {
            break;
          }
          continue;
        }

        console.log();
        console.log(`Task: ${userInput}`);
        console.log("Working on it...");
        console.log();

        const response = await this.agent?.runTask(userInput);
        if (response) {
          console.log();
          console.log("Final Response");
          console.log(response);
        }
        console.log();
      } catch (error: any) {
        console.error(`Error: ${String(error?.message ?? error)}`);
      }
    }

    await this.agent?.shutdown();
    this.rl.close();
  }

  private async initializeAgent(): Promise<void> {
    console.log("Launching browser...");
    this.agent = new BrowserAgentBackend(this.config);
    this.agent.subscribe((event) => this.handleEvent(event));
    await this.agent.initialize();
    console.log("Browser ready!");
    console.log();
  }

  private handleEvent(event: AgentEvent): void {
    if (event.type === "thinking") {
      console.log(`  ${event.message}`);
      return;
    }
    if (event.type === "action") {
      const argsString = JSON.stringify(event.toolArgs);
      console.log(`  [action] ${event.toolName}(${argsString.length > 200 ? `${argsString.slice(0, 200)}...` : argsString})`);
      return;
    }
    if (event.type === "result") {
      const summary = summarizeResult(event.toolName, event.result);
      console.log(`  ${event.result.ok === false ? "[error]" : "[ok]"} ${summary}`);
      return;
    }
    if (event.type === "message") {
      console.log(`  ${event.message}`);
      return;
    }
  }

  private async handleCommand(command: string): Promise<boolean> {
    const cmd = command.trim().toLowerCase();
    if (cmd === "/help") {
      printHelp();
      return true;
    }
    if (cmd === "/quit" || cmd === "/exit") {
      console.log("Shutting down...");
      return false;
    }
    if (cmd === "/status") {
      console.log(JSON.stringify(await this.agent?.getStatus(), null, 2));
      return true;
    }
    if (cmd === "/tabs") {
      const tabs = await this.agent?.engine.listTabs();
      for (const tab of tabs ?? []) {
        console.log(`#${tab.index} ${tab.active ? "*" : " "} ${tab.title} - ${tab.url}`);
      }
      return true;
    }
    if (cmd === "/screenshot") {
      const result = await this.agent?.tools.screenshot();
      console.log(result?.ok ? `Screenshot saved: ${result.path}` : `Error: ${result?.error}`);
      return true;
    }
    if (cmd === "/stop") {
      await this.agent?.stop();
      console.log("Task stop request sent.");
      return true;
    }
    if (cmd === "/clear") {
      await this.agent?.initialize();
      console.log("Conversation history cleared.");
      return true;
    }
    if (cmd === "/headless") {
      await this.agent?.shutdown();
      this.config.headless = !this.config.headless;
      console.log(`Headless mode is now ${this.config.headless ? "ON" : "OFF"}. Restarting browser...`);
      await this.initializeAgent();
      return true;
    }

    console.log(`Unknown command: ${command}. Type /help for commands.`);
    return true;
  }
}

function summarizeResult(toolName: string, result: ToolResult): string {
  if (toolName === "navigate") {
    return `Navigated to: ${result.url ?? "?"}`;
  }
  if (toolName === "click") {
    return `Clicked: ${result.target ?? "?"}`;
  }
  if (toolName === "type_text") {
    return `Typed: "${result.text ?? "?"}"`;
  }
  if (toolName === "snapshot") {
    return `Snapshot: ${result.stats?.refs ?? 0} refs (${result.stats?.interactive ?? 0} interactive)`;
  }
  if (toolName === "screenshot") {
    return `Screenshot saved: ${result.path ?? "?"}`;
  }
  if (toolName === "press_key") {
    return `Pressed: ${result.key ?? "?"}`;
  }
  if (toolName === "list_tabs" || toolName === "get_cookies") {
    return `Count: ${result.count ?? 0}`;
  }
  if (toolName === "wait_for") {
    return "Wait completed";
  }
  if (toolName === "evaluate_js") {
    return `JS result: ${String(result.result ?? "").slice(0, 100)}`;
  }
  if (toolName === "scroll_page") {
    return `Scrolled ${result.direction ?? "down"}`;
  }
  if (result.error) {
    return `Error: ${String(result.error).slice(0, 100)}`;
  }
  return `${toolName} completed`;
}

async function main(): Promise<void> {
  const ui = new TerminalUI();
  await ui.run();
}

void main().catch((error) => {
  console.error(String(error?.message ?? error));
  process.exitCode = 1;
});
