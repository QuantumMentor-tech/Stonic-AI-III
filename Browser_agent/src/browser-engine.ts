import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  chromium,
  type Browser,
  type BrowserContext,
  type ConsoleMessage,
  type Page
} from "playwright";

import type { BrowserStatus, ToolResult } from "./types";

function sanitizeFilename(filename: string): string {
  return String(filename || "")
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, "_")
    .trim();
}

function extensionFromUrl(rawUrl: string): string {
  try {
    const { pathname } = new URL(rawUrl);
    const ext = path.extname(pathname || "");
    return ext && ext.length <= 10 ? ext : "";
  } catch {
    return "";
  }
}

export class BrowserEngine {
  private readonly headless: boolean;
  private readonly userDataDir: string;
  readonly downloadsDir: string;
  readonly screenshotsDir: string;

  private browser: Browser | null = null;
  private context: BrowserContext | null = null;
  private activePage: Page | null = null;
  private consoleMessages: Array<Record<string, any>> = [];
  private pageErrors: Array<Record<string, any>> = [];
  private observedPages = new WeakSet<Page>();
  constructor(options: { headless?: boolean; userDataDir?: string; downloadsDir?: string; screenshotsDir?: string } = {}) {
    this.headless = options.headless ?? false;
    this.userDataDir = options.userDataDir ?? path.join(os.homedir(), ".browser_agent", "chromium_profile");
    this.downloadsDir = options.downloadsDir ?? path.join(os.homedir(), "Downloads");
    this.screenshotsDir = options.screenshotsDir ?? path.join(os.homedir(), ".browser_agent", "screenshots");

    fs.mkdirSync(this.userDataDir, { recursive: true });
    fs.mkdirSync(this.downloadsDir, { recursive: true });
    fs.mkdirSync(this.screenshotsDir, { recursive: true });
  }

  async launch(): Promise<BrowserStatus> {
    if (this.context) {
      return this.status();
    }

    const launchArgs = [
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-sync",
      "--disable-background-networking",
      "--disable-component-update",
      "--disable-features=Translate,MediaRouter",
      "--disable-session-crashed-bubble",
      "--hide-crash-restore-bubble",
      "--password-store=basic",
      "--disable-blink-features=AutomationControlled"
    ];

    if (process.platform === "linux") {
      launchArgs.push("--disable-dev-shm-usage");
    }

    this.context = await chromium.launchPersistentContext(this.userDataDir, {
      headless: this.headless,
      args: launchArgs,
      downloadsPath: this.downloadsDir,
      viewport: { width: 1280, height: 900 },
      userAgent:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
      acceptDownloads: true,
      ignoreHTTPSErrors: true
    });
    this.browser = this.context.browser();

    await this.context.addInitScript(`
      Object.defineProperty(navigator, 'webdriver', {
        get: () => undefined
      });
    `);

    this.context.on("page", (page) => {
      this.setupPageListeners(page);
      this.activePage = page;
    });

    const existingPages = this.context.pages();
    if (existingPages.length === 0) {
      const page = await this.context.newPage();
      this.setupPageListeners(page);
      this.activePage = page;
    } else {
      for (const page of existingPages) {
        this.setupPageListeners(page);
      }
      this.activePage = existingPages[existingPages.length - 1];
    }

    return this.status();
  }

  async status(): Promise<BrowserStatus> {
    if (!this.context) {
      return { running: false };
    }

    const pages: Array<{ url: string; title: string }> = [];
    if (this.context) {
      for (const page of this.context.pages()) {
        pages.push({
          url: page.url(),
          title: await safePageTitle(page)
        });
      }
    }

    return {
      running: true,
      headless: this.headless,
      pages,
      activePage: this.activePage?.url() ?? null
    };
  }

  createDownloadPath(rawFilename: string | undefined, rawUrl = ""): string {
    const suggested = sanitizeFilename(rawFilename || "");
    const fallbackName = suggested || `download_${Date.now()}`;
    const inferredExt = path.extname(fallbackName) ? "" : extensionFromUrl(rawUrl);
    const filename = inferredExt ? `${fallbackName}${inferredExt}` : fallbackName;
    const parsed = path.parse(filename);
    let attempt = 0;
    let candidate = path.join(this.downloadsDir, filename);

    while (fs.existsSync(candidate)) {
      attempt += 1;
      candidate = path.join(this.downloadsDir, `${parsed.name} (${attempt})${parsed.ext}`);
    }

    return candidate;
  }

  async getActivePage(): Promise<Page> {
    if (!this.activePage || this.activePage.isClosed()) {
      const pages = this.context?.pages() ?? [];
      if (pages.length === 0) {
        throw new Error("No active page. Browser start karo pehle.");
      }
      this.activePage = pages[pages.length - 1];
    }
    return this.activePage;
  }

  async navigate(url: string, timeout_ms = 30000): Promise<ToolResult> {
    const page = await this.getActivePage();
    const targetUrl = /^(https?:\/\/|file:\/\/|about:)/.test(url) ? url : `https://${url}`;

    try {
      const response = await page.goto(targetUrl, {
        timeout: timeout_ms,
        waitUntil: "domcontentloaded"
      });
      return {
        ok: true,
        url: page.url(),
        title: await page.title(),
        status: response?.status() ?? null
      };
    } catch (error: any) {
      if (String(error?.message ?? "").toLowerCase().includes("timeout")) {
        return {
          ok: false,
          url: page.url(),
          error: `Navigation timeout (${timeout_ms}ms) for ${targetUrl}`
        };
      }
      return { ok: false, url: targetUrl, error: String(error?.message ?? error) };
    }
  }

  async openTab(url = "about:blank"): Promise<ToolResult> {
    if (!this.context) {
      throw new Error("Browser not started.");
    }

    const page = await this.context.newPage();
    this.setupPageListeners(page);
    this.activePage = page;

    if (url && url !== "about:blank") {
      await this.navigate(url);
    }

    return {
      ok: true,
      url: page.url(),
      title: await safePageTitle(page),
      tabCount: this.context.pages().length
    };
  }

  async closeTab(index?: number): Promise<ToolResult> {
    if (!this.context) {
      throw new Error("Browser not started.");
    }

    const pages = this.context.pages();
    if (pages.length === 0) {
      return { ok: false, error: "No pages to close." };
    }

    const target =
      typeof index === "number"
        ? pages[index]
        : this.activePage ?? pages[pages.length - 1];

    if (!target) {
      return { ok: false, error: `Invalid tab index: ${index}` };
    }

    await target.close();
    const remaining = this.context.pages();
    this.activePage = remaining[remaining.length - 1] ?? null;
    return { ok: true, remainingTabs: remaining.length };
  }

  async listTabs(): Promise<Array<Record<string, any>>> {
    if (!this.context) {
      return [];
    }

    const pages = this.context.pages();
    const tabs: Array<Record<string, any>> = [];
    for (let index = 0; index < pages.length; index += 1) {
      tabs.push({
        index,
        url: pages[index].url(),
        title: await safePageTitle(pages[index]),
        active: pages[index] === this.activePage
      });
    }
    return tabs;
  }

  async focusTab(index: number): Promise<ToolResult> {
    if (!this.context) {
      throw new Error("Browser not started.");
    }

    const page = this.context.pages()[index];
    if (!page) {
      return { ok: false, error: `Invalid tab index: ${index}` };
    }

    this.activePage = page;
    await page.bringToFront();
    return { ok: true, url: page.url() };
  }

  async takeScreenshot({
    full_page = false,
    selector,
    img_type = "png"
  }: {
    full_page?: boolean;
    selector?: string;
    img_type?: "png" | "jpeg";
  } = {}): Promise<ToolResult> {
    const page = await this.getActivePage();

    try {
      const buffer = selector
        ? await page.locator(selector).first().screenshot({ type: img_type })
        : await page.screenshot({ type: img_type, fullPage: full_page });

      const filename = `screenshot_${Date.now()}.${img_type}`;
      const filePath = path.join(this.screenshotsDir, filename);
      fs.writeFileSync(filePath, buffer);

      return {
        ok: true,
        path: filePath,
        base64: buffer.toString("base64").slice(0, 200) + "...",
        size: buffer.length,
        url: page.url()
      };
    } catch (error: any) {
      return { ok: false, error: String(error?.message ?? error) };
    }
  }

  async getConsoleMessages(level?: string): Promise<Array<Record<string, any>>> {
    if (level) {
      return this.consoleMessages.filter((message) => message.type === level);
    }
    return this.consoleMessages.slice(-50);
  }

  async getPageErrors(): Promise<Array<Record<string, any>>> {
    return this.pageErrors.slice(-20);
  }

  async close(): Promise<ToolResult> {
    try {
      if (this.context) {
        await this.context.close();
      }
    } catch {
      // ignore shutdown errors
    } finally {
      this.browser = null;
      this.context = null;
      this.activePage = null;
      this.observedPages = new WeakSet<Page>();
    }

    return { ok: true, message: "Browser closed." };
  }

  get isRunning(): boolean {
    return Boolean(this.context);
  }

  private setupPageListeners(page: Page): void {
    if (this.observedPages.has(page)) {
      return;
    }
    this.observedPages.add(page);

    page.on("console", (message: ConsoleMessage) => {
      this.consoleMessages.push({
        type: message.type(),
        text: message.text(),
        timestamp: nowIso()
      });
      if (this.consoleMessages.length > 500) {
        this.consoleMessages = this.consoleMessages.slice(-500);
      }
    });

    page.on("pageerror", (error: Error) => {
      this.pageErrors.push({
        message: String(error?.message ?? error),
        timestamp: nowIso()
      });
      if (this.pageErrors.length > 200) {
        this.pageErrors = this.pageErrors.slice(-200);
      }
    });

    page.on("close", () => {
      if (this.activePage === page) {
        const pages = this.context?.pages() ?? [];
        this.activePage = pages[pages.length - 1] ?? null;
      }
    });
  }
}

async function safePageTitle(page: Page): Promise<string> {
  try {
    return await page.title();
  } catch {
    return "";
  }
}

function nowIso(): string {
  return new Date().toISOString();
}
