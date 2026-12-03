/**
 * Browser Manager - Production-Grade Browser Automation Engine
 * 
 * Architecture inspired by OpenClaw:
 * - Accessibility Tree Snapshot (not CSS selectors)
 * - Coordinate-based click (not selector-based)
 * - Stable numbered element references
 * - Multi-tab management
 * - Smart logging system
 */

import { chromium, Browser, Page, BrowserContext, ElementHandle } from 'playwright';
import * as path from 'path';
import * as fs from 'fs';

// ─── Persistent Profile Path ─────────────────────────────────────────────────
// Ye folder browser ki sab cookies, logins, passwords save karta hai
// Pehli bar khali hoga — user login karega — phir hamesha saved rahega
const BROWSER_DATA_DIR = path.join(process.cwd(), 'browser-data');

// ─── Smart Logger ────────────────────────────────────────────────────────────
export enum LogLevel {
  DEBUG = 'DEBUG',
  INFO = 'INFO',
  WARN = 'WARN',
  ERROR = 'ERROR',
  SUCCESS = 'SUCCESS',
  TOOL = 'TOOL',
}

interface LogEntry {
  timestamp: string;
  level: LogLevel;
  category: string;
  message: string;
  details?: Record<string, unknown>;
  durationMs?: number;
}

class SmartLogger {
  private logs: LogEntry[] = [];
  private timers: Map<string, number> = new Map();

  private getTimestamp(): string {
    return new Date().toISOString().split('T')[1].split('.')[0]; // HH:MM:SS
  }

  private getIcon(level: LogLevel): string {
    switch (level) {
      case LogLevel.DEBUG: return '🔍';
      case LogLevel.INFO: return '📋';
      case LogLevel.WARN: return '⚠️';
      case LogLevel.ERROR: return '❌';
      case LogLevel.SUCCESS: return '✅';
      case LogLevel.TOOL: return '🔧';
    }
  }

  startTimer(label: string): void {
    this.timers.set(label, Date.now());
  }

  endTimer(label: string): number {
    const start = this.timers.get(label);
    if (!start) return 0;
    const duration = Date.now() - start;
    this.timers.delete(label);
    return duration;
  }

  log(level: LogLevel, category: string, message: string, details?: Record<string, unknown>): void {
    const timestamp = this.getTimestamp();
    const icon = this.getIcon(level);
    
    const entry: LogEntry = { timestamp, level, category, message, details };
    this.logs.push(entry);

    // Smart console output — short but informative
    const detailStr = details 
      ? ` | ${Object.entries(details).map(([k, v]) => {
          const val = typeof v === 'string' && v.length > 80 ? v.slice(0, 80) + '…' : v;
          return `${k}=${JSON.stringify(val)}`;
        }).join(', ')}`
      : '';

    console.log(`  ${icon} [${timestamp}] [${category}] ${message}${detailStr}`);
  }

  logTool(toolName: string, action: string, details?: Record<string, unknown>): void {
    this.log(LogLevel.TOOL, toolName.toUpperCase(), action, details);
  }

  logSuccess(category: string, message: string, durationMs?: number, details?: Record<string, unknown>): void {
    const durStr = durationMs !== undefined ? ` (${durationMs}ms)` : '';
    this.log(LogLevel.SUCCESS, category, `${message}${durStr}`, details);
  }

  logError(category: string, message: string, error?: Error, details?: Record<string, unknown>): void {
    const errDetails = error 
      ? { ...details, error: error.message.split('\n')[0] }
      : details;
    this.log(LogLevel.ERROR, category, message, errDetails);
  }

  logWarn(category: string, message: string, details?: Record<string, unknown>): void {
    this.log(LogLevel.WARN, category, message, details);
  }

  // Get summary of recent activity for debugging
  getRecentSummary(count: number = 10): string {
    return this.logs.slice(-count).map(e => 
      `[${e.timestamp}] ${e.level}: ${e.message}`
    ).join('\n');
  }
}

export const logger = new SmartLogger();

// ─── Element Reference System ────────────────────────────────────────────────
interface ElementInfo {
  ref: number;          // Numbered reference [1], [2], etc.
  role: string;         // Accessibility role
  name: string;         // Accessible name/label
  tag: string;          // HTML tag name
  value: string;        // Current value (for inputs)
  description: string;  // ARIA description
  isEditable: boolean;  // Can text be entered
  isClickable: boolean; // Can be clicked
  isFocused: boolean;   // Currently focused
  isChecked: boolean | null; // For checkboxes/radios
  boundingBox: { x: number; y: number; width: number; height: number } | null;
  selector: string;     // Fallback CSS selector
}

// ─── Tab Info ────────────────────────────────────────────────────────────────
interface TabInfo {
  id: number;
  page: Page;
  title: string;
  url: string;
}

// ─── Browser Manager Class ──────────────────────────────────────────────────

class BrowserManager {
  private browser: Browser | null = null;
  private context: BrowserContext | null = null;
  private tabs: TabInfo[] = [];
  private activeTabId: number = 0;
  private nextTabId: number = 1;
  private elementMap: Map<number, ElementInfo> = new Map(); // ref -> element info
  private lastSnapshotUrl: string = '';
  private lastSnapshotHash: string = '';

  // ─── Browser Lifecycle ──────────────────────────────────────────────────

  async launch(): Promise<void> {
    if (this.context) {
      logger.log(LogLevel.INFO, 'BROWSER', 'Browser already running');
      return;
    }

    logger.startTimer('browser-launch');

    // Check if this is first time (no browser-data folder yet)
    const isFirstRun = !fs.existsSync(BROWSER_DATA_DIR);
    
    if (isFirstRun) {
      logger.log(LogLevel.INFO, 'BROWSER', '🆕 First run! Creating persistent profile folder...');
      logger.log(LogLevel.INFO, 'BROWSER', `📁 Profile path: ${BROWSER_DATA_DIR}`);
      console.log('\n  ╔══════════════════════════════════════════════════════════════╗');
      console.log('  ║  🆕 FIRST RUN — Browser will open with a fresh profile.     ║');
      console.log('  ║  ➡️  Log into your accounts (Gmail, YouTube, etc.)           ║');
      console.log('  ║  ➡️  Your logins will be SAVED for all future sessions!      ║');
      console.log('  ╚══════════════════════════════════════════════════════════════╝\n');
    } else {
      logger.log(LogLevel.INFO, 'BROWSER', '♻️ Loading saved profile (logins/cookies preserved)');
    }

    // Launch with persistent context — this saves ALL data to browser-data/
    // Cookies, localStorage, passwords, sessions — sab kuch!
    this.context = await chromium.launchPersistentContext(BROWSER_DATA_DIR, {
      headless: false,
      viewport: { width: 1366, height: 768 },
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      args: [
        '--start-maximized',
        '--disable-blink-features=AutomationControlled',
        '--no-first-run',
        '--no-default-browser-check',
      ],
    });

    // launchPersistentContext returns a context that also acts as browser
    this.browser = this.context.browser();

    // Create first tab
    const page = await this.context.newPage();
    const tabId = this.nextTabId++;
    this.tabs.push({ id: tabId, page, title: 'New Tab', url: 'about:blank' });
    this.activeTabId = tabId;

    const duration = logger.endTimer('browser-launch');
    logger.logSuccess('BROWSER', 'Browser launched', duration, { 
      viewport: '1366x768', tabs: 1 
    });
  }

  private async getActivePage(): Promise<Page> {
    if (!this.context || this.tabs.length === 0) {
      await this.launch();
    }
    const tab = this.tabs.find(t => t.id === this.activeTabId);
    return tab!.page;
  }

  private async updateTabInfo(): Promise<void> {
    const tab = this.tabs.find(t => t.id === this.activeTabId);
    if (tab) {
      tab.title = await tab.page.title().catch(() => 'Unknown');
      tab.url = tab.page.url();
    }
  }

  // ─── NAVIGATE ────────────────────────────────────────────────────────────

  async navigate(url: string): Promise<string> {
    const page = await this.getActivePage();
    
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
      url = 'https://' + url;
    }

    logger.startTimer('navigate');
    logger.logTool('navigate', `Going to: ${url}`);

    try {
      await page.goto(url, { 
        waitUntil: 'domcontentloaded',
        timeout: 30000,
      });

      // Smart wait — try networkidle but don't block forever
      logger.log(LogLevel.DEBUG, 'NAVIGATE', 'Waiting for page stability...');
      await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {
        logger.logWarn('NAVIGATE', 'Network idle timeout — page may still be loading');
      });

      // Extra settle time for JS-heavy pages
      await page.waitForTimeout(500);

      await this.updateTabInfo();
      const duration = logger.endTimer('navigate');
      const title = await page.title().catch(() => 'Unknown');
      
      logger.logSuccess('NAVIGATE', `Page loaded: "${title}"`, duration, { url: page.url() });
      return `✅ Navigated to: ${page.url()} | Title: "${title}" | Load time: ${duration}ms`;
    } catch (error) {
      const duration = logger.endTimer('navigate');
      logger.logError('NAVIGATE', 'Navigation failed', error as Error, { url, durationMs: duration });
      return `❌ Navigation failed: ${(error as Error).message.split('\n')[0]}`;
    }
  }

  // ─── SEMANTIC SNAPSHOT (Accessibility Tree) ──────────────────────────────

  async snapshot(): Promise<string> {
    const page = await this.getActivePage();
    this.elementMap.clear();

    logger.startTimer('snapshot');
    logger.logTool('snapshot', 'Capturing Accessibility Tree snapshot via CDP...');

    try {
      const title = await page.title().catch(() => 'Unknown');
      const url = page.url();

      // ── Step 1: Get Accessibility Tree via CDP protocol ──
      const cdpSession = await page.context().newCDPSession(page);
      const { nodes } = await cdpSession.send('Accessibility.getFullAXTree');
      await cdpSession.detach();

      if (!nodes || nodes.length === 0) {
        logger.logWarn('SNAPSHOT', 'Accessibility tree is empty');
        return '⚠️ Page has no accessible elements. The page might still be loading.';
      }

      // ── Step 2: Process CDP AX nodes and assign numbered refs ──
      let refCounter = 0;
      const lines: string[] = [];

      // Skip generic/container roles
      const skipRoles = new Set([
        'none', 'generic', 'presentation', 'LineBreak',
        'InlineTextBox', 'StaticText', 'paragraph',
        'group', 'Section', 'article', 'main', 'navigation',
        'banner', 'contentinfo', 'complementary', 'region',
        'RootWebArea', 'WebArea', 'GenericContainer',
        'ignored', 'unknown', 'Abbr', 'Details', 'DescriptionList',
        'DescriptionListDetail', 'DescriptionListTerm', 'Directory',
        'DisclosureTriangle', 'Form', 'LineBreak', 'Legend',
        'List', 'ListItem', 'ListMarker', 'Mark',
        'PluginObject', 'Pre', 'Ruby', 'SVGRoot', 'Time',
        'Tooltip', 'tree', 'status', 'log', 'note', 'definition',
        'term', 'feed', 'math', 'meter', 'timer', 'toolbar',
      ]);

      // Interactive roles we want to capture
      const interactiveRoles = new Set([
        'link', 'button', 'textbox', 'searchbox', 'combobox',
        'checkbox', 'radio', 'slider', 'switch', 'tab', 'tabpanel',
        'menuitem', 'menuitemcheckbox', 'menuitemradio',
        'option', 'listbox', 'spinbutton', 'progressbar',
        'treeitem', 'row', 'cell', 'columnheader', 'rowheader',
        'img', 'figure', 'dialog', 'alertdialog', 'alert',
        'heading', 'MenuItem', 'PopUpButton',
        'TextField', 'SearchField', 'StaticText',
      ]);

      // Helper to extract value from CDP AX property
      const getAXValue = (prop: any): string => {
        if (!prop) return '';
        if (prop.value !== undefined) return String(prop.value);
        return '';
      };

      for (const node of nodes) {
        if (node.ignored) continue;

        const role = getAXValue(node.role) || '';
        const name = getAXValue(node.name) || '';
        const value = getAXValue(node.value) || '';
        const description = getAXValue(node.description) || '';

        // Normalize role names (CDP uses different casing sometimes)
        const roleLower = role.toLowerCase();

        const isInteractive = interactiveRoles.has(role) || interactiveRoles.has(roleLower);
        const hasUsefulContent = name.trim().length > 0 || value.trim().length > 0;
        const shouldSkip = skipRoles.has(role) || skipRoles.has(roleLower);

        if (isInteractive && hasUsefulContent && !shouldSkip) {
          refCounter++;
          const ref = refCounter;

          // Check properties for additional state
          let checked: boolean | undefined;
          let expanded: boolean | undefined;
          let selected = false;
          let disabled = false;
          let focused = false;

          if (node.properties) {
            for (const prop of node.properties) {
              const propName = prop.name;
              const propVal = getAXValue(prop.value);
              if (propName === 'checked') checked = propVal === 'true';
              if (propName === 'expanded') expanded = propVal === 'true';
              if (propName === 'selected') selected = propVal === 'true';
              if (propName === 'disabled') disabled = propVal === 'true';
              if (propName === 'focused') focused = propVal === 'true';
            }
          }

          // Build compact but informative line
          let line = `[${ref}] ${roleLower}`;
          if (name.trim()) line += ` "${name.trim().slice(0, 80)}"`;
          if (value.trim()) line += ` value="${value.trim().slice(0, 50)}"`;
          if (checked !== undefined) line += ` checked=${checked}`;
          if (selected) line += ` selected`;
          if (disabled) line += ` disabled`;
          if (expanded !== undefined) line += ` expanded=${expanded}`;
          if (description.trim()) line += ` desc="${description.trim().slice(0, 50)}"`;

          lines.push(line);

          // Store element info for interaction
          this.elementMap.set(ref, {
            ref,
            role: roleLower,
            name: name.trim(),
            tag: roleLower,
            value: value.trim(),
            description: description.trim(),
            isEditable: ['textbox', 'searchbox', 'combobox', 'spinbutton', 'textfield', 'searchfield'].includes(roleLower),
            isClickable: ['link', 'button', 'tab', 'menuitem', 'checkbox', 'radio', 'switch', 'option', 'treeitem', 'popupbutton'].includes(roleLower),
            isFocused: focused,
            isChecked: checked !== undefined ? checked : null,
            boundingBox: null,
            selector: '',
          });
        }
      }

      // ── Step 3: Build output ──
      const duration = logger.endTimer('snapshot');
      const elemCount = this.elementMap.size;

      logger.logSuccess('SNAPSHOT', `Captured ${elemCount} elements via CDP`, duration, {
        page: title, url: url.slice(0, 60), totalAXNodes: nodes.length,
      });

      this.lastSnapshotUrl = url;

      let output = `📋 SNAPSHOT — "${title}"\n`;
      output += `🔗 ${url}\n`;
      output += `─────────────────────────────────────────\n`;
      output += lines.join('\n');
      output += `\n─────────────────────────────────────────\n`;
      output += `📊 ${elemCount} interactive elements found (from ${nodes.length} AX nodes)\n`;
      output += `💡 Use ref numbers like 1, 2, 3 to interact.\n`;
      output += `   Example: click ref=5, type ref=3 text="hello"`;

      return output;

    } catch (error) {
      logger.endTimer('snapshot');
      logger.logError('SNAPSHOT', 'Failed to capture snapshot', error as Error);
      return `❌ Snapshot failed: ${(error as Error).message.split('\n')[0]}`;
    }
  }

  // ─── CLICK (Coordinate-based with A11y resolution) ──────────────────────

  async click(ref: string): Promise<string> {
    const page = await this.getActivePage();
    const refNum = parseInt(ref.replace(/[^0-9]/g, ''));
    const element = this.elementMap.get(refNum);

    if (!element) {
      logger.logError('CLICK', `Ref [${refNum}] not found`, undefined, {
        available: `${this.elementMap.size} elements`,
      });
      return `❌ Element [${refNum}] not found. Run snapshot first. Available refs: 1 to ${this.elementMap.size}`;
    }

    logger.startTimer('click');
    logger.logTool('click', `Clicking [${refNum}] ${element.role} "${element.name.slice(0, 40)}"...`);

    // Strategy 1: Use accessibility name + role to find element
    const strategies = [
      {
        name: 'A11y Role+Name',
        action: async () => {
          const locator = this.getLocatorByA11y(page, element);
          if (locator) {
            await locator.click({ timeout: 8000 });
            return true;
          }
          return false;
        },
      },
      {
        name: 'Text Content',
        action: async () => {
          if (element.name) {
            const locator = page.getByText(element.name, { exact: false }).first();
            await locator.click({ timeout: 8000 });
            return true;
          }
          return false;
        },
      },
      {
        name: 'ARIA Label',
        action: async () => {
          if (element.name) {
            const locator = page.locator(`[aria-label="${element.name}"]`).first();
            const count = await locator.count();
            if (count > 0) {
              await locator.click({ timeout: 8000 });
              return true;
            }
          }
          return false;
        },
      },
    ];

    for (let i = 0; i < strategies.length; i++) {
      const strategy = strategies[i];
      try {
        logger.log(LogLevel.DEBUG, 'CLICK', `Strategy ${i + 1}/${strategies.length}: ${strategy.name}`);
        const success = await strategy.action();
        if (success) {
          await page.waitForTimeout(600); // Let page react
          const duration = logger.endTimer('click');
          logger.logSuccess('CLICK', `Clicked [${refNum}] via ${strategy.name}`, duration, {
            element: `${element.role} "${element.name.slice(0, 30)}"`,
          });
          return `✅ Clicked [${refNum}] ${element.role} "${element.name.slice(0, 50)}" (${strategy.name}) — ${duration}ms`;
        }
      } catch (error) {
        logger.logWarn('CLICK', `Strategy "${strategy.name}" failed: ${(error as Error).message.split('\n')[0]}`);
        if (i === strategies.length - 1) {
          const duration = logger.endTimer('click');
          logger.logError('CLICK', `All strategies failed for [${refNum}]`, error as Error, {
            element: `${element.role} "${element.name.slice(0, 30)}"`,
            durationMs: duration,
          });
          return `❌ Failed to click [${refNum}] "${element.name.slice(0, 50)}" after ${strategies.length} strategies: ${(error as Error).message.split('\n')[0]}`;
        }
      }
    }

    logger.endTimer('click');
    return `❌ All click strategies exhausted for [${refNum}]`;
  }

  // ─── TYPE ────────────────────────────────────────────────────────────────

  async type(ref: string, text: string, pressEnter: boolean = false): Promise<string> {
    const page = await this.getActivePage();
    const refNum = parseInt(ref.replace(/[^0-9]/g, ''));
    const element = this.elementMap.get(refNum);

    if (!element) {
      logger.logError('TYPE', `Ref [${refNum}] not found`);
      return `❌ Element [${refNum}] not found. Run snapshot first.`;
    }

    logger.startTimer('type');
    logger.logTool('type', `Typing in [${refNum}] ${element.role}: "${text.slice(0, 40)}..."`, {
      pressEnter, 
    });

    try {
      const locator = this.getLocatorByA11y(page, element);
      
      if (locator) {
        // Clear existing content first
        await locator.fill('');
        await page.waitForTimeout(100);
        
        // Type with human-like delay for better compatibility
        await locator.fill(text);
        
        if (pressEnter) {
          await page.waitForTimeout(200);
          await locator.press('Enter');
        }
      } else {
        // Fallback: try getByRole or getByPlaceholder
        if (element.name) {
          const fallback = page.getByPlaceholder(element.name, { exact: false }).first();
          await fallback.fill(text);
          if (pressEnter) {
            await page.waitForTimeout(200);
            await fallback.press('Enter');
          }
        } else {
          throw new Error('Cannot locate input element');
        }
      }

      await page.waitForTimeout(300);
      const duration = logger.endTimer('type');
      
      logger.logSuccess('TYPE', `Typed in [${refNum}]`, duration, {
        text: text.slice(0, 30),
        pressEnter,
      });

      return `✅ Typed "${text.slice(0, 50)}" in [${refNum}] ${element.role}${pressEnter ? ' + pressed Enter' : ''} — ${duration}ms`;

    } catch (error) {
      const duration = logger.endTimer('type');
      logger.logError('TYPE', `Failed to type in [${refNum}]`, error as Error, {
        text: text.slice(0, 30),
        durationMs: duration,
      });
      return `❌ Failed to type in [${refNum}]: ${(error as Error).message.split('\n')[0]}`;
    }
  }

  // ─── SCROLL ──────────────────────────────────────────────────────────────

  async scroll(direction: 'up' | 'down', amount: number = 500): Promise<string> {
    const page = await this.getActivePage();
    const scrollAmount = direction === 'down' ? amount : -amount;

    logger.logTool('scroll', `Scrolling ${direction} by ${amount}px`);

    const scrollInfo = await page.evaluate((y) => {
      const before = window.scrollY;
      window.scrollBy(0, y);
      const after = window.scrollY;
      return {
        before: Math.round(before),
        after: Math.round(after),
        pageHeight: Math.round(document.body.scrollHeight),
        viewportHeight: window.innerHeight,
      };
    }, scrollAmount);

    logger.logSuccess('SCROLL', `Scrolled ${direction}`, undefined, {
      from: scrollInfo.before,
      to: scrollInfo.after,
      pageHeight: scrollInfo.pageHeight,
    });

    return `✅ Scrolled ${direction} by ${amount}px | Position: ${scrollInfo.after}px / ${scrollInfo.pageHeight}px total`;
  }

  // ─── SCREENSHOT ──────────────────────────────────────────────────────────

  async screenshot(fullPage: boolean = false): Promise<string> {
    const page = await this.getActivePage();

    logger.startTimer('screenshot');
    logger.logTool('screenshot', fullPage ? 'Full page capture' : 'Viewport capture');

    try {
      const buffer = await page.screenshot({ fullPage });
      const base64 = buffer.toString('base64');
      const sizeKB = Math.round(buffer.length / 1024);
      const duration = logger.endTimer('screenshot');

      logger.logSuccess('SCREENSHOT', `Captured screenshot`, duration, { 
        sizeKB, fullPage,
      });

      // Return base64 for AI vision (if model supports it)
      return `✅ Screenshot captured (${sizeKB}KB) | Base64 data available for vision analysis.\n[IMAGE_BASE64:${base64}]`;
    } catch (error) {
      logger.endTimer('screenshot');
      logger.logError('SCREENSHOT', 'Failed to capture', error as Error);
      return `❌ Screenshot failed: ${(error as Error).message.split('\n')[0]}`;
    }
  }

  // ─── EXTRACT ─────────────────────────────────────────────────────────────

  async extract(ref?: string): Promise<string> {
    const page = await this.getActivePage();

    logger.startTimer('extract');
    logger.logTool('extract', ref ? `Extracting from [${ref}]` : 'Extracting page content');

    try {
      if (ref) {
        const refNum = parseInt(ref.replace(/[^0-9]/g, ''));
        const element = this.elementMap.get(refNum);

        if (!element) {
          logger.logError('EXTRACT', `Ref [${refNum}] not found`);
          return `❌ Element [${refNum}] not found. Run snapshot first.`;
        }

        // Try to get text using a11y locator
        const locator = this.getLocatorByA11y(page, element);
        if (locator) {
          const text = await locator.innerText({ timeout: 10000 });
          const duration = logger.endTimer('extract');
          logger.logSuccess('EXTRACT', `Extracted ${text.length} chars from [${refNum}]`, duration);
          return text.trim() || 'No text content found.';
        }
      }

      // Extract main page content
      const content = await page.evaluate(() => {
        // Priority: main content areas
        const selectors = ['main', 'article', '[role="main"]', '#content', '.content', '#main'];
        for (const sel of selectors) {
          const el = document.querySelector(sel);
          if (el && (el as HTMLElement).innerText.trim().length > 50) {
            return (el as HTMLElement).innerText.slice(0, 5000);
          }
        }
        // Fallback to body
        return document.body.innerText.slice(0, 5000);
      });

      const duration = logger.endTimer('extract');
      logger.logSuccess('EXTRACT', `Extracted ${content.length} chars from page`, duration);
      return content.trim() || 'No content extracted.';

    } catch (error) {
      logger.endTimer('extract');
      logger.logError('EXTRACT', 'Extraction failed', error as Error);
      return `❌ Extract failed: ${(error as Error).message.split('\n')[0]}`;
    }
  }

  // ─── WAIT ────────────────────────────────────────────────────────────────

  async wait(ms: number): Promise<string> {
    const page = await this.getActivePage();
    const safeDuration = Math.min(Math.max(ms, 100), 15000); // Clamp 100ms to 15s
    
    logger.logTool('wait', `Waiting ${safeDuration}ms...`);
    await page.waitForTimeout(safeDuration);
    logger.logSuccess('WAIT', `Waited ${safeDuration}ms`);
    
    return `✅ Waited ${safeDuration}ms`;
  }

  // ─── SELECT OPTION ──────────────────────────────────────────────────────

  async selectOption(ref: string, value: string): Promise<string> {
    const page = await this.getActivePage();
    const refNum = parseInt(ref.replace(/[^0-9]/g, ''));
    const element = this.elementMap.get(refNum);

    if (!element) {
      return `❌ Element [${refNum}] not found. Run snapshot first.`;
    }

    logger.startTimer('select');
    logger.logTool('select_option', `Selecting "${value}" in [${refNum}]`);

    try {
      const locator = this.getLocatorByA11y(page, element);
      if (locator) {
        await locator.selectOption({ label: value }, { timeout: 8000 });
      } else {
        // Try by name/label
        if (element.name) {
          await page.getByLabel(element.name).selectOption({ label: value });
        }
      }

      const duration = logger.endTimer('select');
      logger.logSuccess('SELECT', `Selected "${value}" in [${refNum}]`, duration);
      return `✅ Selected "${value}" in [${refNum}] — ${duration}ms`;

    } catch (error) {
      logger.endTimer('select');
      logger.logError('SELECT', 'Selection failed', error as Error);
      return `❌ Failed to select option: ${(error as Error).message.split('\n')[0]}`;
    }
  }

  // ─── HOVER ──────────────────────────────────────────────────────────────

  async hover(ref: string): Promise<string> {
    const page = await this.getActivePage();
    const refNum = parseInt(ref.replace(/[^0-9]/g, ''));
    const element = this.elementMap.get(refNum);

    if (!element) {
      return `❌ Element [${refNum}] not found. Run snapshot first.`;
    }

    logger.logTool('hover', `Hovering over [${refNum}] ${element.role} "${element.name.slice(0, 30)}"`);

    try {
      const locator = this.getLocatorByA11y(page, element);
      if (locator) {
        await locator.hover({ timeout: 8000 });
      }
      await page.waitForTimeout(300);
      logger.logSuccess('HOVER', `Hovered over [${refNum}]`);
      return `✅ Hovering over [${refNum}] "${element.name.slice(0, 50)}"`;

    } catch (error) {
      logger.logError('HOVER', 'Hover failed', error as Error);
      return `❌ Failed to hover on [${refNum}]: ${(error as Error).message.split('\n')[0]}`;
    }
  }

  // ─── PRESS KEY ──────────────────────────────────────────────────────────

  async pressKey(key: string): Promise<string> {
    const page = await this.getActivePage();

    // Map common names to Playwright key names
    const keyMap: Record<string, string> = {
      'enter': 'Enter',
      'tab': 'Tab',
      'escape': 'Escape',
      'esc': 'Escape',
      'backspace': 'Backspace',
      'delete': 'Delete',
      'space': 'Space',
      'arrowup': 'ArrowUp',
      'arrowdown': 'ArrowDown',
      'arrowleft': 'ArrowLeft',
      'arrowright': 'ArrowRight',
      'home': 'Home',
      'end': 'End',
      'pageup': 'PageUp',
      'pagedown': 'PageDown',
    };

    const resolvedKey = keyMap[key.toLowerCase()] || key;
    logger.logTool('press_key', `Pressing "${resolvedKey}"`);

    try {
      await page.keyboard.press(resolvedKey);
      await page.waitForTimeout(200);
      logger.logSuccess('PRESS_KEY', `Pressed "${resolvedKey}"`);
      return `✅ Pressed key: ${resolvedKey}`;
    } catch (error) {
      logger.logError('PRESS_KEY', 'Key press failed', error as Error, { key: resolvedKey });
      return `❌ Failed to press "${resolvedKey}": ${(error as Error).message.split('\n')[0]}`;
    }
  }

  // ─── GO BACK / FORWARD ──────────────────────────────────────────────────

  async goBack(): Promise<string> {
    const page = await this.getActivePage();
    logger.logTool('go_back', 'Navigating back...');

    try {
      await page.goBack({ waitUntil: 'domcontentloaded', timeout: 15000 });
      await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
      await this.updateTabInfo();
      const title = await page.title().catch(() => 'Unknown');
      logger.logSuccess('GO_BACK', `Went back to "${title}"`);
      return `✅ Went back to: "${title}" — ${page.url()}`;
    } catch (error) {
      logger.logError('GO_BACK', 'Failed to go back', error as Error);
      return `❌ Failed to go back: ${(error as Error).message.split('\n')[0]}`;
    }
  }

  async goForward(): Promise<string> {
    const page = await this.getActivePage();
    logger.logTool('go_forward', 'Navigating forward...');

    try {
      await page.goForward({ waitUntil: 'domcontentloaded', timeout: 15000 });
      await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
      await this.updateTabInfo();
      const title = await page.title().catch(() => 'Unknown');
      logger.logSuccess('GO_FORWARD', `Went forward to "${title}"`);
      return `✅ Went forward to: "${title}" — ${page.url()}`;
    } catch (error) {
      logger.logError('GO_FORWARD', 'Failed to go forward', error as Error);
      return `❌ Failed to go forward: ${(error as Error).message.split('\n')[0]}`;
    }
  }

  // ─── GET URL ─────────────────────────────────────────────────────────────

  async getUrl(): Promise<string> {
    const page = await this.getActivePage();
    const url = page.url();
    const title = await page.title().catch(() => 'Unknown');
    logger.logTool('get_url', `Current: ${url}`);
    return `📍 Current URL: ${url}\n📄 Title: "${title}"`;
  }

  // ─── TAB MANAGEMENT ─────────────────────────────────────────────────────

  async newTab(url?: string): Promise<string> {
    if (!this.context) await this.launch();
    
    logger.logTool('new_tab', `Creating new tab${url ? ` with URL: ${url}` : ''}`);

    const page = await this.context!.newPage();
    const tabId = this.nextTabId++;
    this.tabs.push({ id: tabId, page, title: 'New Tab', url: url || 'about:blank' });
    this.activeTabId = tabId;

    if (url) {
      await this.navigate(url);
    }

    logger.logSuccess('NEW_TAB', `Created tab #${tabId}`, undefined, { totalTabs: this.tabs.length });
    return `✅ New tab #${tabId} created${url ? ` and navigated to ${url}` : ''} | Total tabs: ${this.tabs.length}`;
  }

  async switchTab(tabId: number): Promise<string> {
    const tab = this.tabs.find(t => t.id === tabId);
    if (!tab) {
      const availableTabs = this.tabs.map(t => `#${t.id}: "${t.title}"`).join(', ');
      return `❌ Tab #${tabId} not found. Available: ${availableTabs}`;
    }

    this.activeTabId = tabId;
    await tab.page.bringToFront();
    await this.updateTabInfo();
    
    logger.logSuccess('SWITCH_TAB', `Switched to tab #${tabId}`, undefined, {
      title: tab.title, url: tab.url.slice(0, 60),
    });

    return `✅ Switched to tab #${tabId}: "${tab.title}" — ${tab.url}`;
  }

  async closeTab(tabId?: number): Promise<string> {
    const targetId = tabId || this.activeTabId;
    const tabIndex = this.tabs.findIndex(t => t.id === targetId);
    
    if (tabIndex === -1) {
      return `❌ Tab #${targetId} not found.`;
    }

    const tab = this.tabs[tabIndex];
    await tab.page.close();
    this.tabs.splice(tabIndex, 1);

    logger.logSuccess('CLOSE_TAB', `Closed tab #${targetId}`, undefined, {
      title: tab.title, remainingTabs: this.tabs.length,
    });

    // Switch to another tab if available
    if (this.tabs.length > 0) {
      this.activeTabId = this.tabs[this.tabs.length - 1].id;
      await this.tabs[this.tabs.length - 1].page.bringToFront();
    }

    return `✅ Closed tab #${targetId} "${tab.title}" | Remaining: ${this.tabs.length} tabs`;
  }

  async listTabs(): Promise<string> {
    const tabsList = this.tabs.map(t => {
      const active = t.id === this.activeTabId ? ' 👈 ACTIVE' : '';
      return `  #${t.id}: "${t.title}" — ${t.url.slice(0, 60)}${active}`;
    }).join('\n');

    return `📑 Open Tabs (${this.tabs.length}):\n${tabsList}`;
  }

  // ─── WAIT FOR ELEMENT ────────────────────────────────────────────────────

  async waitForElement(text: string, timeoutMs: number = 10000): Promise<string> {
    const page = await this.getActivePage();
    
    logger.startTimer('wait-element');
    logger.logTool('wait_for_element', `Waiting for "${text}" to appear...`, { timeoutMs });

    try {
      await page.getByText(text, { exact: false }).first().waitFor({
        state: 'visible',
        timeout: timeoutMs,
      });
      
      const duration = logger.endTimer('wait-element');
      logger.logSuccess('WAIT_ELEMENT', `Found "${text}"`, duration);
      return `✅ Element with text "${text}" appeared after ${duration}ms`;
      
    } catch (error) {
      const duration = logger.endTimer('wait-element');
      logger.logWarn('WAIT_ELEMENT', `"${text}" not found within ${timeoutMs}ms`, { durationMs: duration });
      return `⚠️ Element with text "${text}" did not appear within ${timeoutMs}ms`;
    }
  }

  // ─── FILL FORM ──────────────────────────────────────────────────────────

  async fillForm(fields: Array<{ ref: string; value: string }>): Promise<string> {
    logger.startTimer('fill-form');
    logger.logTool('fill_form', `Filling ${fields.length} fields`);

    const results: string[] = [];

    for (const field of fields) {
      const result = await this.type(field.ref, field.value);
      results.push(`[${field.ref}] → "${field.value.slice(0, 20)}": ${result.startsWith('✅') ? 'OK' : 'FAIL'}`);
    }

    const duration = logger.endTimer('fill-form');
    const successCount = results.filter(r => r.includes('OK')).length;
    
    logger.logSuccess('FILL_FORM', `Filled ${successCount}/${fields.length} fields`, duration);

    return `✅ Form filled: ${successCount}/${fields.length} successful\n${results.join('\n')}`;
  }

  // ─── CLOSE BROWSER ──────────────────────────────────────────────────────

  async close(): Promise<void> {
    if (this.context) {
      logger.log(LogLevel.INFO, 'BROWSER', `Closing browser (${this.tabs.length} tabs)... Logins saved to browser-data/`);
      await this.context.close();
      this.browser = null;
      this.context = null;
      this.tabs = [];
      this.elementMap.clear();
      logger.logSuccess('BROWSER', 'Browser closed — profile saved for next session');
    }
  }

  // ─── HELPER: Get Playwright Locator from A11y Element ───────────────────

  private getLocatorByA11y(page: Page, element: ElementInfo) {
    try {
      // Map a11y roles to Playwright role locators
      const roleMap: Record<string, string> = {
        'link': 'link',
        'button': 'button',
        'textbox': 'textbox',
        'searchbox': 'searchbox',
        'combobox': 'combobox',
        'checkbox': 'checkbox',
        'radio': 'radio',
        'slider': 'slider',
        'switch': 'switch',
        'tab': 'tab',
        'tabpanel': 'tabpanel',
        'menuitem': 'menuitem',
        'option': 'option',
        'listbox': 'listbox',
        'spinbutton': 'spinbutton',
        'heading': 'heading',
        'img': 'img',
        'dialog': 'dialog',
        'alertdialog': 'alertdialog',
        'alert': 'alert',
        'progressbar': 'progressbar',
        'treeitem': 'treeitem',
        'row': 'row',
        'cell': 'cell',
        'columnheader': 'columnheader',
        'rowheader': 'rowheader',
      };

      const playwrightRole = roleMap[element.role];
      
      if (playwrightRole && element.name) {
        return page.getByRole(playwrightRole as any, { 
          name: element.name,
          exact: false,
        }).first();
      }

      // Fallback: try by label
      if (element.name) {
        return page.getByLabel(element.name, { exact: false }).first();
      }

      return null;
    } catch {
      return null;
    }
  }
}

// Singleton instance
export const browserManager = new BrowserManager();
