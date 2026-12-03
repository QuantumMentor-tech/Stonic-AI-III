/**
 * Tool Executor - Routes tool calls to browser manager
 * Production-grade with smart logging and error context
 */

import { browserManager, logger, LogLevel } from './browser-manager.js';

export interface ToolCall {
  name: string;
  args: Record<string, unknown>;
}

export interface ToolResult {
  name: string;
  result: string;
}

export async function executeTool(toolCall: ToolCall): Promise<ToolResult> {
  const { name, args } = toolCall;

  logger.startTimer(`tool-${name}`);
  logger.log(LogLevel.TOOL, 'EXECUTOR', `▶ ${name}`, args as Record<string, unknown>);

  let result: string;

  try {
    switch (name) {
      // ─── Core Navigation ─────────────────────────────────────────
      case 'navigate':
        result = await browserManager.navigate(args.url as string);
        break;

      case 'go_back':
        result = await browserManager.goBack();
        break;

      case 'go_forward':
        result = await browserManager.goForward();
        break;

      case 'get_url':
        result = await browserManager.getUrl();
        break;

      // ─── Page Understanding ──────────────────────────────────────
      case 'snapshot':
        result = await browserManager.snapshot();
        break;

      case 'screenshot':
        result = await browserManager.screenshot(args.fullPage as boolean);
        break;

      case 'extract':
        result = await browserManager.extract(args.ref as string);
        break;

      // ─── Element Interaction ──────────────────────────────────────
      case 'click':
        result = await browserManager.click(args.ref as string);
        break;

      case 'type':
        result = await browserManager.type(
          args.ref as string,
          args.text as string,
          args.pressEnter as boolean
        );
        break;

      case 'hover':
        result = await browserManager.hover(args.ref as string);
        break;

      case 'select_option':
        result = await browserManager.selectOption(
          args.ref as string,
          args.value as string
        );
        break;

      // ─── Keyboard ────────────────────────────────────────────────
      case 'press_key':
        result = await browserManager.pressKey(args.key as string);
        break;

      // ─── Scrolling ───────────────────────────────────────────────
      case 'scroll':
        result = await browserManager.scroll(
          args.direction as 'up' | 'down',
          args.amount as number
        );
        break;

      // ─── Tab Management ──────────────────────────────────────────
      case 'new_tab':
        result = await browserManager.newTab(args.url as string);
        break;

      case 'switch_tab':
        result = await browserManager.switchTab(args.tabId as number);
        break;

      case 'close_tab':
        result = await browserManager.closeTab(args.tabId as number);
        break;

      case 'list_tabs':
        result = await browserManager.listTabs();
        break;

      // ─── Waiting ─────────────────────────────────────────────────
      case 'wait':
        result = await browserManager.wait(args.ms as number);
        break;

      case 'wait_for_element':
        result = await browserManager.waitForElement(
          args.text as string,
          args.timeout as number
        );
        break;

      // ─── Unknown Tool ────────────────────────────────────────────
      default:
        result = `❌ Unknown tool: ${name}. Available tools: navigate, snapshot, click, type, hover, select_option, press_key, scroll, screenshot, extract, go_back, go_forward, get_url, new_tab, switch_tab, close_tab, list_tabs, wait, wait_for_element`;
        logger.logError('EXECUTOR', `Unknown tool called: ${name}`);
    }
  } catch (error) {
    const errorMsg = (error as Error).message;
    result = `❌ Tool "${name}" crashed: ${errorMsg.split('\n')[0]}`;
    logger.logError('EXECUTOR', `Tool "${name}" crashed`, error as Error, args as Record<string, unknown>);
  }

  const duration = logger.endTimer(`tool-${name}`);

  // Log result summary
  const isSuccess = result.startsWith('✅');
  const isWarning = result.startsWith('⚠️');
  const isError = result.startsWith('❌');

  if (isSuccess) {
    logger.log(LogLevel.SUCCESS, 'EXECUTOR', `◀ ${name} completed (${duration}ms)`);
  } else if (isWarning) {
    logger.logWarn('EXECUTOR', `◀ ${name} warning (${duration}ms)`);
  } else if (isError) {
    logger.logError('EXECUTOR', `◀ ${name} failed (${duration}ms)`);
  }

  // Smart console display — short for success, full for errors
  const displayLimit = isError ? 300 : 120;
  const displayResult = result.length > displayLimit
    ? result.slice(0, displayLimit) + '…'
    : result;

  console.log(`  📤 [RESULT] ${displayResult}\n`);

  return { name, result };
}

export async function executeTools(toolCalls: ToolCall[]): Promise<ToolResult[]> {
  const results: ToolResult[] = [];

  console.log(`\n${'═'.repeat(50)}`);
  console.log(`  🔄 EXECUTING ${toolCalls.length} TOOL(S)`);
  console.log(`${'═'.repeat(50)}`);

  for (let i = 0; i < toolCalls.length; i++) {
    const call = toolCalls[i];
    console.log(`\n  ── Tool ${i + 1}/${toolCalls.length}: ${call.name} ──`);
    const result = await executeTool(call);
    results.push(result);
  }

  console.log(`\n${'═'.repeat(50)}`);
  const successCount = results.filter(r => r.result.startsWith('✅')).length;
  const failCount = results.filter(r => r.result.startsWith('❌')).length;
  console.log(`  📊 DONE: ${successCount} success, ${failCount} failed, ${results.length} total`);
  console.log(`${'═'.repeat(50)}\n`);

  return results;
}
