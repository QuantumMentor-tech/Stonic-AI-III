/**
 * Browser AI Terminal - Entry Point
 * Professional terminal chatbot with browser automation
 */

import * as readline from 'readline';
import { config } from 'dotenv';
import { BrowserAgent } from './agent.js';
import { browserManager, logger, LogLevel } from './tools/browser-manager.js';

config();

const ANSI_RESET = '\x1b[0m';
const ANSI_RE = /\x1b\[[0-9;]*m/g;

const THEME = {
  text: '38;5;252',
  muted: '38;5;245',
  accent: '38;5;81',
  accentStrong: '38;5;45',
  success: '38;5;114',
  warn: '38;5;221',
  danger: '38;5;203',
  border: '38;5;239',
};

function paint(code: string, value: string): string {
  return `\x1b[${code}m${value}${ANSI_RESET}`;
}

function stripAnsi(value: string): string {
  return value.replace(ANSI_RE, '');
}

function terminalWidth(): number {
  const columns = process.stdout.columns ?? 104;
  return Math.max(76, Math.min(116, columns));
}

function fitLine(value: string, width: number): string {
  const plain = stripAnsi(value);
  if (plain.length > width) {
    return `${plain.slice(0, Math.max(0, width - 3))}...`;
  }
  return value + ' '.repeat(width - plain.length);
}

function panel(title: string, lines: string[]): string {
  const width = terminalWidth();
  const inner = width - 4;
  const safeTitle = ` ${title.toUpperCase()} `;
  const left = Math.max(2, Math.floor((inner - safeTitle.length) / 2));
  const right = Math.max(2, inner - safeTitle.length - left);

  const top = `+${'-'.repeat(left)}${safeTitle}${'-'.repeat(right)}+`;
  const bottom = `+${'-'.repeat(inner)}+`;
  const body = lines.map((line) => `| ${fitLine(line, inner)} |`).join('\n');

  return [
    paint(THEME.border, top),
    paint(THEME.border, body),
    paint(THEME.border, bottom),
  ].join('\n');
}

function divider(char = '-', width = terminalWidth()): string {
  return paint(THEME.border, char.repeat(Math.max(24, width)));
}

function wrapText(value: string, width: number): string[] {
  const output: string[] = [];

  for (const paragraph of value.split('\n')) {
    const text = paragraph.trim();

    if (!text) {
      output.push('');
      continue;
    }

    let line = '';
    for (const word of text.split(/\s+/)) {
      if (!line) {
        line = word;
        continue;
      }

      if (line.length + 1 + word.length <= width) {
        line += ` ${word}`;
      } else {
        output.push(line);
        line = word;
      }
    }

    if (line) output.push(line);
  }

  return output.length ? output : [''];
}

function formatCommands(): string[] {
  const commandRows = [
    { cmd: 'type <request>', desc: 'Send any natural-language task' },
    { cmd: 'status', desc: 'Show runtime details' },
    { cmd: 'clear', desc: 'Reset conversation history' },
    { cmd: 'exit | quit', desc: 'Close browser and end session' },
    { cmd: 'ESC', desc: 'Abort currently running task' },
  ];

  return commandRows.map(({ cmd, desc }) => {
    const commandCell = fitLine(paint(THEME.accent, cmd), 20);
    return `${commandCell}  ${paint(THEME.muted, '-')}  ${paint(THEME.text, desc)}`;
  });
}

function showStartupDashboard(): void {
  const overview = [
    paint(THEME.accentStrong, 'BROWSER AI TERMINAL'),
    paint(THEME.muted, 'Professional automation cockpit for web workflows'),
    '',
    `${paint(THEME.muted, 'Engine :')} ${paint(THEME.text, 'Gemini 3 Pro (Thinking: HIGH)')}`,
    `${paint(THEME.muted, 'Browser:')} ${paint(THEME.text, 'Chromium via Playwright')}`,
    `${paint(THEME.muted, 'Tools  :')} ${paint(THEME.text, '18 browser automation actions')}`,
    `${paint(THEME.muted, 'Mode   :')} ${paint(THEME.text, 'Accessibility Tree + Semantic Snapshot')}`,
  ];

  console.log('');
  console.log(panel('Cortexa Control Deck', overview));
  console.log(panel('Quick Commands', formatCommands()));
  console.log('');
}

function printInfo(label: string, message: string): void {
  console.log(`${paint(THEME.muted, `[${label}]`)} ${paint(THEME.text, message)}`);
}

function printSuccess(message: string): void {
  console.log(`${paint(THEME.success, '[READY]')} ${paint(THEME.text, message)}`);
}

function printWarn(message: string): void {
  console.log(`${paint(THEME.warn, '[WARN]')} ${paint(THEME.text, message)}`);
}

function printError(message: string): void {
  console.error(`${paint(THEME.danger, '[ERROR]')} ${paint(THEME.text, message)}`);
}

async function main() {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    printError('GEMINI_API_KEY not found in .env file.');
    printInfo('HINT', 'Create .env with: GEMINI_API_KEY=your_api_key_here');
    process.exit(1);
  }

  showStartupDashboard();

  logger.log(LogLevel.INFO, 'SYSTEM', 'Initializing Browser AI Agent...');
  logger.log(LogLevel.INFO, 'SYSTEM', `API Key: ${apiKey.slice(0, 8)}...${apiKey.slice(-4)}`);

  const agent = new BrowserAgent(apiKey);

  readline.emitKeypressEvents(process.stdin);

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  let isAgentThinking = false;
  let taskStartTime = 0;

  process.stdin.on('keypress', (str, key) => {
    if (key && key.name === 'escape' && isAgentThinking) {
      console.log('');
      printWarn('ESC pressed. Stopping current task...');
      agent.abort();
    }
  });

  logger.logSuccess('SYSTEM', 'Agent ready. Type your request below.');
  printSuccess('Agent online. Enter your instruction.');

  const prompt = () => {
    rl.question(`\n${paint(THEME.accentStrong, 'YOU > ')} `, async (input) => {
      const trimmedInput = input.trim();

      if (!trimmedInput) {
        prompt();
        return;
      }

      const lowerInput = trimmedInput.toLowerCase();

      if (lowerInput === 'exit' || lowerInput === 'quit') {
        printInfo('SYSTEM', 'Shutting down browser and exiting...');
        await browserManager.close();
        rl.close();
        process.exit(0);
      }

      if (lowerInput === 'clear') {
        agent.clearHistory();
        printInfo('SYSTEM', 'Conversation history cleared.');
        prompt();
        return;
      }

      if (lowerInput === 'status') {
        const recentSummary = logger.getRecentSummary(1).split('\n')[0] || 'No logs yet';
        const statusLines = [
          `${paint(THEME.muted, 'Browser:')} ${paint(THEME.success, 'Running')}`,
          `${paint(THEME.muted, 'Model  :')} ${paint(THEME.text, 'Gemini 3 Pro (Thinking=HIGH)')}`,
          `${paint(THEME.muted, 'Tools  :')} ${paint(THEME.text, '18 available')}`,
          `${paint(THEME.muted, 'Logs   :')} ${paint(THEME.text, stripAnsi(recentSummary).slice(0, 84))}`,
        ];

        console.log('');
        console.log(panel('Agent Status', statusLines));
        prompt();
        return;
      }

      try {
        taskStartTime = Date.now();
        console.log('');
        printInfo('CORE', 'Agent is reasoning. Press ESC to interrupt.');
        console.log(divider());

        if (process.stdin.isTTY) process.stdin.setRawMode(true);
        isAgentThinking = true;

        const response = await agent.chat(trimmedInput);

        isAgentThinking = false;
        if (process.stdin.isTTY) process.stdin.setRawMode(false);

        const taskDuration = Date.now() - taskStartTime;
        const durationLabel = taskDuration > 1000
          ? `${(taskDuration / 1000).toFixed(1)}s`
          : `${taskDuration}ms`;
        const wrapped = wrapText(response, terminalWidth() - 12);

        console.log('');
        console.log(panel(`Agent Response | ${durationLabel}`, wrapped));
      } catch (error) {
        isAgentThinking = false;
        if (process.stdin.isTTY) process.stdin.setRawMode(false);

        const errorMsg = (error as Error).message;
        printError(`Agent error: ${errorMsg.split('\n')[0]}`);

        if (errorMsg.includes('API key')) {
          printInfo('HINT', 'Check GEMINI_API_KEY in .env file.');
        } else if (errorMsg.includes('quota') || errorMsg.includes('rate')) {
          printInfo('HINT', 'API rate limit hit. Wait a moment and retry.');
        } else if (errorMsg.includes('timeout')) {
          printInfo('HINT', 'Request timed out. The page may be slow or unresponsive.');
        }
      }

      prompt();
    });
  };

  process.on('SIGINT', async () => {
    console.log('');
    printWarn('SIGINT received. Shutting down...');
    await browserManager.close();
    process.exit(0);
  });

  process.on('uncaughtException', (error) => {
    printError(`Uncaught exception: ${error.message}`);
    logger.logError('SYSTEM', 'Uncaught exception', error);
  });

  prompt();
}

main().catch((error) => {
  printError(`Fatal: ${error.message}`);
  process.exit(1);
});
