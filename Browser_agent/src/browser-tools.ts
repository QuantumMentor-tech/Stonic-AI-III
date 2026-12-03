import fs from "node:fs";
import path from "node:path";

import { devices, type Dialog, type Locator, type Page } from "playwright";

import { BrowserEngine } from "./browser-engine";
import { getPageHtml, getPageSnapshot, getPageText, querySelectorAll } from "./snapshot";
import { wrapExternalContent } from "./security";
import type { ToolResult } from "./types";

export class BrowserTools {
  private readonly engine: BrowserEngine;
  private lastSnapshotRefs: Record<string, { role: string; name?: string; nth?: number }> = {};

  constructor(engine: BrowserEngine) {
    this.engine = engine;
  }

  async navigate({ url, timeout_ms = 30000 }: { url: string; timeout_ms?: number }): Promise<ToolResult> {
    return this.engine.navigate(url, timeout_ms);
  }

  async go_back(): Promise<ToolResult> {
    const page = await this.engine.getActivePage();
    try {
      await page.goBack({ timeout: 10000 });
      return { ok: true, url: page.url(), title: await page.title() };
    } catch (error: any) {
      return { ok: false, error: String(error?.message ?? error) };
    }
  }

  async go_forward(): Promise<ToolResult> {
    const page = await this.engine.getActivePage();
    try {
      await page.goForward({ timeout: 10000 });
      return { ok: true, url: page.url(), title: await page.title() };
    } catch (error: any) {
      return { ok: false, error: String(error?.message ?? error) };
    }
  }

  async reload(): Promise<ToolResult> {
    const page = await this.engine.getActivePage();
    try {
      await page.reload({ timeout: 15000 });
      return { ok: true, url: page.url(), title: await page.title() };
    } catch (error: any) {
      return { ok: false, error: String(error?.message ?? error) };
    }
  }

  async click({
    ref,
    selector,
    double_click = false,
    button = "left",
    modifiers,
    delay_ms = 0,
    timeout_ms = 8000
  }: {
    ref?: string;
    selector?: string;
    double_click?: boolean;
    button?: "left" | "right" | "middle";
    modifiers?: Array<"Alt" | "Control" | "Meta" | "Shift">;
    delay_ms?: number;
    timeout_ms?: number;
  } = {}): Promise<ToolResult> {
    const page = await this.engine.getActivePage();
    const locator = this.resolveLocator(page, ref, selector);

    try {
      if (delay_ms > 0) {
        await locator.hover({ timeout: timeout_ms });
        await page.waitForTimeout(delay_ms);
      }

      const clickOptions: Record<string, any> = { timeout: timeout_ms };
      if (button !== "left") {
        clickOptions.button = button;
      }
      if (modifiers?.length) {
        clickOptions.modifiers = modifiers;
      }

      if (double_click) {
        await locator.dblclick(clickOptions);
      } else {
        await locator.click(clickOptions);
      }
      return { ok: true, action: "click", target: ref ?? selector };
    } catch (error: any) {
      return { ok: false, error: this.friendlyError(error, ref ?? selector) };
    }
  }

  async type_text({
    text,
    ref,
    selector,
    submit = false,
    slowly = false,
    timeout_ms = 8000
  }: {
    text: string;
    ref?: string;
    selector?: string;
    submit?: boolean;
    slowly?: boolean;
    timeout_ms?: number;
  }): Promise<ToolResult> {
    const page = await this.engine.getActivePage();
    const locator = this.resolveLocator(page, ref, selector);

    try {
      if (slowly) {
        await locator.click({ timeout: timeout_ms });
        await locator.type(text, { timeout: timeout_ms, delay: 75 });
      } else {
        await locator.fill(text, { timeout: timeout_ms });
      }
      if (submit) {
        await locator.press("Enter", { timeout: timeout_ms });
      }
      return { ok: true, action: "type", text: text.slice(0, 100), submit };
    } catch (error: any) {
      return { ok: false, error: this.friendlyError(error, ref ?? selector) };
    }
  }

  async press_key({ key, delay_ms = 0 }: { key: string; delay_ms?: number }): Promise<ToolResult> {
    const page = await this.engine.getActivePage();
    try {
      await page.keyboard.press(key, { delay: Math.max(0, delay_ms) });
      return { ok: true, action: "press", key };
    } catch (error: any) {
      return { ok: false, error: String(error?.message ?? error) };
    }
  }

  async hover({
    ref,
    selector,
    timeout_ms = 8000
  }: {
    ref?: string;
    selector?: string;
    timeout_ms?: number;
  } = {}): Promise<ToolResult> {
    const page = await this.engine.getActivePage();
    const locator = this.resolveLocator(page, ref, selector);

    try {
      await locator.hover({ timeout: timeout_ms });
      return { ok: true, action: "hover", target: ref ?? selector };
    } catch (error: any) {
      return { ok: false, error: this.friendlyError(error, ref ?? selector) };
    }
  }

  async drag({
    start_ref,
    start_selector,
    end_ref,
    end_selector,
    timeout_ms = 8000
  }: {
    start_ref?: string;
    start_selector?: string;
    end_ref?: string;
    end_selector?: string;
    timeout_ms?: number;
  } = {}): Promise<ToolResult> {
    const page = await this.engine.getActivePage();
    const startLocator = this.resolveLocator(page, start_ref, start_selector);
    const endLocator = this.resolveLocator(page, end_ref, end_selector);

    try {
      await startLocator.dragTo(endLocator, { timeout: timeout_ms });
      return { ok: true, action: "drag" };
    } catch (error: any) {
      return { ok: false, error: String(error?.message ?? error) };
    }
  }

  async select_option({
    values,
    ref,
    selector,
    timeout_ms = 8000
  }: {
    values: string[];
    ref?: string;
    selector?: string;
    timeout_ms?: number;
  }): Promise<ToolResult> {
    const page = await this.engine.getActivePage();
    const locator = this.resolveLocator(page, ref, selector);

    try {
      await locator.selectOption(values, { timeout: timeout_ms });
      return { ok: true, action: "select", values };
    } catch (error: any) {
      return { ok: false, error: this.friendlyError(error, ref ?? selector) };
    }
  }

  async fill_form({
    fields,
    timeout_ms = 8000
  }: {
    fields: Array<{ ref: string; value: any; type?: "text" | "checkbox" | "radio" }>;
    timeout_ms?: number;
  }): Promise<ToolResult> {
    const page = await this.engine.getActivePage();
    const results: Array<Record<string, any>> = [];

    for (const field of fields) {
      const ref = String(field.ref ?? "").trim();
      if (!ref) {
        continue;
      }

      const locator = this.resolveLocator(page, ref, undefined);
      try {
        if (field.type === "checkbox" || field.type === "radio") {
          const checked = [true, 1, "1", "true", "True"].includes(field.value);
          await locator.setChecked(checked, { timeout: timeout_ms });
        } else {
          await locator.fill(String(field.value ?? ""), { timeout: timeout_ms });
        }
        results.push({ ref, ok: true });
      } catch (error: any) {
        results.push({ ref, ok: false, error: String(error?.message ?? error) });
      }
    }

    return { ok: true, action: "fill_form", results };
  }

  async scroll_into_view({
    ref,
    selector,
    timeout_ms = 20000
  }: {
    ref?: string;
    selector?: string;
    timeout_ms?: number;
  } = {}): Promise<ToolResult> {
    const page = await this.engine.getActivePage();
    const locator = this.resolveLocator(page, ref, selector);

    try {
      await locator.scrollIntoViewIfNeeded({ timeout: timeout_ms });
      return { ok: true, action: "scroll_into_view", target: ref ?? selector };
    } catch (error: any) {
      return { ok: false, error: this.friendlyError(error, ref ?? selector) };
    }
  }

  async scroll_page({
    direction = "down",
    amount = 500
  }: {
    direction?: "up" | "down" | "left" | "right" | "top" | "bottom";
    amount?: number;
  } = {}): Promise<ToolResult> {
    const page = await this.engine.getActivePage();
    try {
      if (direction === "down") {
        await page.evaluate((pixels) => window.scrollBy(0, pixels), amount);
      } else if (direction === "up") {
        await page.evaluate((pixels) => window.scrollBy(0, -pixels), amount);
      } else if (direction === "right") {
        await page.evaluate((pixels) => window.scrollBy(pixels, 0), amount);
      } else if (direction === "left") {
        await page.evaluate((pixels) => window.scrollBy(-pixels, 0), amount);
      } else if (direction === "top") {
        await page.evaluate(() => window.scrollTo(0, 0));
      } else if (direction === "bottom") {
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      }
      return { ok: true, action: "scroll", direction, amount };
    } catch (error: any) {
      return { ok: false, error: String(error?.message ?? error) };
    }
  }

  async highlight({
    ref,
    selector
  }: {
    ref?: string;
    selector?: string;
  } = {}): Promise<ToolResult> {
    const page = await this.engine.getActivePage();
    const locator = this.resolveLocator(page, ref, selector);
    try {
      await (locator as any).highlight();
      return { ok: true, action: "highlight", target: ref ?? selector };
    } catch (error: any) {
      return { ok: false, error: String(error?.message ?? error) };
    }
  }

  async wait_for({
    time_ms,
    text,
    text_gone,
    selector,
    url,
    load_state,
    js_function,
    timeout_ms = 20000
  }: {
    time_ms?: number;
    text?: string;
    text_gone?: string;
    selector?: string;
    url?: string;
    load_state?: "load" | "domcontentloaded" | "networkidle";
    js_function?: string;
    timeout_ms?: number;
  } = {}): Promise<ToolResult> {
    const page = await this.engine.getActivePage();
    const results: Record<string, any> = {};

    try {
      if (time_ms) {
        const bounded = Math.min(Math.max(0, time_ms), 30000);
        await page.waitForTimeout(bounded);
        results.waitedMs = bounded;
      }
      if (text) {
        await page.getByText(text).first().waitFor({ state: "visible", timeout: timeout_ms });
        results.textFound = text;
      }
      if (text_gone) {
        await page.getByText(text_gone).first().waitFor({ state: "hidden", timeout: timeout_ms });
        results.textGone = text_gone;
      }
      if (selector) {
        await page.locator(selector).first().waitFor({ state: "visible", timeout: timeout_ms });
        results.selectorFound = selector;
      }
      if (url) {
        await page.waitForURL(url, { timeout: timeout_ms });
        results.urlMatched = url;
      }
      if (load_state) {
        await page.waitForLoadState(load_state, { timeout: timeout_ms });
        results.loadState = load_state;
      }
      if (js_function) {
        await page.waitForFunction(js_function, undefined, { timeout: timeout_ms });
        results.jsFunctionReturned = true;
      }
      return { ok: true, action: "wait", ...results };
    } catch (error: any) {
      return { ok: false, error: String(error?.message ?? error), ...results };
    }
  }

  async snapshot({
    interactive_only = false,
    compact = true,
    max_depth,
    selector,
    frame_selector
  }: {
    interactive_only?: boolean;
    compact?: boolean;
    max_depth?: number;
    selector?: string;
    frame_selector?: string;
  } = {}): Promise<ToolResult> {
    const page = await this.engine.getActivePage();
    const result = await getPageSnapshot(page, {
      interactive_only,
      compact,
      max_depth,
      selector,
      frame_selector
    });

    this.lastSnapshotRefs = result.refs;

    return {
      ...result,
      url: page.url(),
      title: await page.title(),
      snapshot: wrapExternalContent(result.snapshot, "browser", false)
    };
  }

  async screenshot({
    full_page = false,
    selector,
    img_type = "png"
  }: {
    full_page?: boolean;
    selector?: string;
    img_type?: "png" | "jpeg";
  } = {}): Promise<ToolResult> {
    return this.engine.takeScreenshot({ full_page, selector, img_type });
  }

  async get_page_text({ max_chars = 50000 }: { max_chars?: number } = {}): Promise<ToolResult> {
    const page = await this.engine.getActivePage();
    const text = await getPageText(page, max_chars);
    return {
      ok: true,
      text: wrapExternalContent(text, "browser", false),
      url: page.url(),
      chars: text.length
    };
  }

  async get_page_html({
    selector,
    max_chars = 100000
  }: {
    selector?: string;
    max_chars?: number;
  } = {}): Promise<ToolResult> {
    const page = await this.engine.getActivePage();
    const html = await getPageHtml(page, selector, max_chars);
    return {
      ok: true,
      html: html.length > 5000 ? `${html.slice(0, 5000)}...` : html,
      chars: html.length
    };
  }

  async query_selector({
    selector,
    limit = 20,
    max_text_chars = 500
  }: {
    selector: string;
    limit?: number;
    max_text_chars?: number;
  }): Promise<ToolResult> {
    const page = await this.engine.getActivePage();
    const matches = await querySelectorAll(page, selector, limit, max_text_chars);
    return { ok: true, matches, count: matches.length };
  }

  async open_tab({ url = "about:blank" }: { url?: string } = {}): Promise<ToolResult> {
    return this.engine.openTab(url);
  }

  async close_tab({ index }: { index?: number } = {}): Promise<ToolResult> {
    return this.engine.closeTab(index);
  }

  async list_tabs(): Promise<ToolResult> {
    const tabs = await this.engine.listTabs();
    return { ok: true, tabs, count: tabs.length };
  }

  async focus_tab({ index }: { index: number }): Promise<ToolResult> {
    return this.engine.focusTab(index);
  }

  async evaluate_js({
    js_code,
    ref,
    timeout_ms = 20000
  }: {
    js_code: string;
    ref?: string;
    timeout_ms?: number;
  }): Promise<ToolResult> {
    const page = await this.engine.getActivePage();
    const boundedTimeout = Math.max(1000, Math.min(120000, timeout_ms));

    try {
      let result: any;
      if (ref) {
        const locator = this.resolveLocator(page, ref, undefined);
        result = await locator.evaluate(
          async (element, payload) => {
            const fn = eval(`(${payload.source})`);
            const output = typeof fn === "function" ? fn(element) : fn;
            if (output && typeof output.then === "function") {
              return Promise.race([
                output,
                new Promise((_, reject) =>
                  setTimeout(() => reject(new Error(`evaluate timed out after ${payload.timeout}ms`)), payload.timeout)
                )
              ]);
            }
            return output;
          },
          { source: js_code, timeout: boundedTimeout }
        );
      } else {
        result = await page.evaluate(
          async (payload) => {
            const fn = eval(`(${payload.source})`);
            const output = typeof fn === "function" ? fn() : fn;
            if (output && typeof output.then === "function") {
              return Promise.race([
                output,
                new Promise((_, reject) =>
                  setTimeout(() => reject(new Error(`evaluate timed out after ${payload.timeout}ms`)), payload.timeout)
                )
              ]);
            }
            return output;
          },
          { source: js_code, timeout: boundedTimeout }
        );
      }

      const serialized =
        result == null ? "null" : typeof result === "object" ? JSON.stringify(result).slice(0, 5000) : String(result).slice(0, 5000);
      return { ok: true, result: serialized };
    } catch (error: any) {
      return { ok: false, error: String(error?.message ?? error) };
    }
  }

  async wait_for_download({ timeout_ms = 30000 }: { timeout_ms?: number } = {}): Promise<ToolResult> {
    const page = await this.engine.getActivePage();
    try {
      const download = await page.waitForEvent("download", { timeout: timeout_ms });
      const savePath = this.engine.createDownloadPath(download.suggestedFilename(), download.url());
      await download.saveAs(savePath);
      return {
        ok: true,
        url: download.url(),
        filename: path.basename(savePath),
        path: savePath
      };
    } catch (error: any) {
      return { ok: false, error: String(error?.message ?? error) };
    }
  }

  async download_by_click({
    ref,
    selector,
    timeout_ms = 30000
  }: {
    ref?: string;
    selector?: string;
    timeout_ms?: number;
  } = {}): Promise<ToolResult> {
    const page = await this.engine.getActivePage();
    const locator = this.resolveLocator(page, ref, selector);

    try {
      const downloadPromise = page.waitForEvent("download", { timeout: timeout_ms });
      await locator.click({ timeout: 8000 });
      const download = await downloadPromise;
      const savePath = this.engine.createDownloadPath(download.suggestedFilename(), download.url());
      await download.saveAs(savePath);
      return {
        ok: true,
        url: download.url(),
        filename: path.basename(savePath),
        path: savePath
      };
    } catch (error: any) {
      return { ok: false, error: String(error?.message ?? error) };
    }
  }

  async upload_files({
    file_paths,
    ref,
    selector,
    timeout_ms = 30000
  }: {
    file_paths: string[];
    ref?: string;
    selector?: string;
    timeout_ms?: number;
  }): Promise<ToolResult> {
    const page = await this.engine.getActivePage();
    const validPaths = file_paths.filter((filePath) => fs.existsSync(filePath));
    if (validPaths.length === 0) {
      return { ok: false, error: "No valid file paths provided." };
    }

    try {
      if (ref || selector) {
        const locator = this.resolveLocator(page, ref, selector);
        await locator.setInputFiles(validPaths);
        try {
          const handle = await locator.elementHandle();
          if (handle) {
            await handle.evaluate((element) => {
              element.dispatchEvent(new Event("input", { bubbles: true }));
              element.dispatchEvent(new Event("change", { bubbles: true }));
            });
          }
        } catch {
          // ignore compatibility event failures
        }
      } else {
        const chooserPromise = page.waitForEvent("filechooser", { timeout: timeout_ms });
        const chooser = await chooserPromise;
        await chooser.setFiles(validPaths);
      }

      return { ok: true, action: "upload", files: validPaths };
    } catch (error: any) {
      return { ok: false, error: String(error?.message ?? error) };
    }
  }

  async handle_dialog({
    accept = true,
    prompt_text,
    timeout_ms = 10000
  }: {
    accept?: boolean;
    prompt_text?: string;
    timeout_ms?: number;
  } = {}): Promise<ToolResult> {
    const page = await this.engine.getActivePage();
    const dialogResult: Record<string, any> = { handled: false };

    const listener = async (dialog: Dialog) => {
      dialogResult.type = dialog.type();
      dialogResult.message = dialog.message();
      if (accept) {
        await dialog.accept(prompt_text ?? "");
      } else {
        await dialog.dismiss();
      }
      dialogResult.handled = true;
    };

    page.once("dialog", listener);
    await page.waitForTimeout(timeout_ms);

    if (dialogResult.handled) {
      return { ok: true, ...dialogResult };
    }

    page.removeListener("dialog", listener);
    return { ok: false, error: "No dialog appeared within timeout." };
  }

  async save_as_pdf({ path: targetPath }: { path?: string } = {}): Promise<ToolResult> {
    const page = await this.engine.getActivePage();
    try {
      const savePath = targetPath ?? path.join(this.engine.downloadsDir, `page_${Date.now()}.pdf`);
      await page.pdf({ path: savePath, printBackground: true });
      return { ok: true, path: savePath };
    } catch (error: any) {
      return { ok: false, error: String(error?.message ?? error) };
    }
  }

  async get_cookies(): Promise<ToolResult> {
    const page = await this.engine.getActivePage();
    try {
      const cookies = await page.context().cookies();
      return { ok: true, cookies, count: cookies.length };
    } catch (error: any) {
      return { ok: false, error: String(error?.message ?? error) };
    }
  }

  async set_cookie({ cookie }: { cookie: Record<string, any> }): Promise<ToolResult> {
    const page = await this.engine.getActivePage();
    try {
      if (!cookie?.name || cookie?.value == null) {
        return { ok: false, error: "cookie name and value are required" };
      }
      if (!cookie.url && !(cookie.domain && cookie.path)) {
        cookie.url = page.url();
      }
      await page.context().addCookies([cookie as any]);
      return { ok: true, action: "set_cookie", name: cookie.name };
    } catch (error: any) {
      return { ok: false, error: String(error?.message ?? error) };
    }
  }

  async clear_cookies(): Promise<ToolResult> {
    const page = await this.engine.getActivePage();
    try {
      await page.context().clearCookies();
      return { ok: true, action: "clear_cookies" };
    } catch (error: any) {
      return { ok: false, error: String(error?.message ?? error) };
    }
  }

  async get_storage({
    kind = "local",
    key
  }: {
    kind?: "local" | "session";
    key?: string;
  } = {}): Promise<ToolResult> {
    const page = await this.engine.getActivePage();
    try {
      const values = await page.evaluate(
        ({ storageKind, storageKey }) => {
          const store = storageKind === "session" ? window.sessionStorage : window.localStorage;
          if (storageKey) {
            const value = store.getItem(storageKey);
            return value === null ? {} : { [storageKey]: value };
          }
          const output: Record<string, string> = {};
          for (let index = 0; index < store.length; index += 1) {
            const currentKey = store.key(index);
            if (!currentKey) {
              continue;
            }
            const value = store.getItem(currentKey);
            if (value !== null) {
              output[currentKey] = value;
            }
          }
          return output;
        },
        { storageKind: kind, storageKey: key ?? null }
      );
      return { ok: true, kind, values };
    } catch (error: any) {
      return { ok: false, error: String(error?.message ?? error) };
    }
  }

  async set_storage({
    key,
    value,
    kind = "local"
  }: {
    key: string;
    value: string;
    kind?: "local" | "session";
  }): Promise<ToolResult> {
    const page = await this.engine.getActivePage();
    try {
      await page.evaluate(
        ({ storageKind, storageKey, storageValue }) => {
          const store = storageKind === "session" ? window.sessionStorage : window.localStorage;
          store.setItem(storageKey, storageValue);
        },
        {
          storageKind: kind,
          storageKey: key,
          storageValue: value
        }
      );
      return { ok: true, action: "set_storage", kind, key };
    } catch (error: any) {
      return { ok: false, error: String(error?.message ?? error) };
    }
  }

  async clear_storage({ kind = "local" }: { kind?: "local" | "session" } = {}): Promise<ToolResult> {
    const page = await this.engine.getActivePage();
    try {
      await page.evaluate((storageKind) => {
        const store = storageKind === "session" ? window.sessionStorage : window.localStorage;
        store.clear();
      }, kind);
      return { ok: true, action: "clear_storage", kind };
    } catch (error: any) {
      return { ok: false, error: String(error?.message ?? error) };
    }
  }

  async resize_viewport({ width, height }: { width: number; height: number }): Promise<ToolResult> {
    const page = await this.engine.getActivePage();
    try {
      await page.setViewportSize({ width: Math.max(1, width), height: Math.max(1, height) });
      return { ok: true, width, height };
    } catch (error: any) {
      return { ok: false, error: String(error?.message ?? error) };
    }
  }

  async emulate_device({ device_name }: { device_name: string }): Promise<ToolResult> {
    try {
      const device = (devices as Record<string, any>)[device_name];
      if (!device) {
        return { ok: false, error: `Unknown device. Available: ${Object.keys(devices).slice(0, 20).join(", ")}` };
      }
      const page = await this.engine.getActivePage();
      if (device.viewport) {
        await page.setViewportSize(device.viewport);
      }
      return { ok: true, device: device_name, viewport: device.viewport ?? null };
    } catch (error: any) {
      return { ok: false, error: String(error?.message ?? error) };
    }
  }

  async emulate_color_scheme({
    scheme = "dark"
  }: {
    scheme?: "dark" | "light" | "no-preference";
  } = {}): Promise<ToolResult> {
    const page = await this.engine.getActivePage();
    try {
      await page.emulateMedia({ colorScheme: scheme });
      return { ok: true, colorScheme: scheme };
    } catch (error: any) {
      return { ok: false, error: String(error?.message ?? error) };
    }
  }

  async set_offline({ offline = true }: { offline?: boolean } = {}): Promise<ToolResult> {
    const page = await this.engine.getActivePage();
    try {
      await page.context().setOffline(offline);
      return { ok: true, offline };
    } catch (error: any) {
      return { ok: false, error: String(error?.message ?? error) };
    }
  }

  async set_extra_headers({ headers }: { headers: Record<string, string> }): Promise<ToolResult> {
    const page = await this.engine.getActivePage();
    try {
      await page.context().setExtraHTTPHeaders(headers);
      return { ok: true, headers: Object.keys(headers) };
    } catch (error: any) {
      return { ok: false, error: String(error?.message ?? error) };
    }
  }

  async set_http_credentials({
    username,
    password,
    clear = false
  }: {
    username?: string;
    password?: string;
    clear?: boolean;
  } = {}): Promise<ToolResult> {
    const page = await this.engine.getActivePage();
    try {
      const contextAny = page.context() as any;
      if (typeof contextAny.setHTTPCredentials !== "function") {
        return { ok: false, error: "HTTP credentials runtime update is not supported by this Playwright version." };
      }
      if (clear) {
        await contextAny.setHTTPCredentials(undefined);
        return { ok: true, action: "clear_credentials" };
      }
      if (!username) {
        return { ok: false, error: "username is required (or set clear=True)" };
      }
      await contextAny.setHTTPCredentials({ username, password: password ?? "" });
      return { ok: true, action: "set_credentials", username };
    } catch (error: any) {
      return { ok: false, error: String(error?.message ?? error) };
    }
  }

  async set_geolocation({
    latitude,
    longitude,
    accuracy = 100,
    clear = false
  }: {
    latitude?: number;
    longitude?: number;
    accuracy?: number;
    clear?: boolean;
  } = {}): Promise<ToolResult> {
    const page = await this.engine.getActivePage();
    try {
      if (clear) {
        await page.context().setGeolocation(null as any);
        await page.context().clearPermissions();
        return { ok: true, action: "clear_geolocation" };
      }
      if (latitude == null || longitude == null) {
        return { ok: false, error: "latitude and longitude are required" };
      }
      await page.context().setGeolocation({ latitude, longitude, accuracy });
      try {
        const currentUrl = new URL(page.url());
        await page.context().grantPermissions(["geolocation"], { origin: `${currentUrl.protocol}//${currentUrl.host}` });
      } catch {
        // ignore permission grant failures
      }
      return { ok: true, latitude, longitude };
    } catch (error: any) {
      return { ok: false, error: String(error?.message ?? error) };
    }
  }

  async get_console_messages({ level }: { level?: string } = {}): Promise<ToolResult> {
    const messages = await this.engine.getConsoleMessages(level);
    return { ok: true, messages, count: messages.length };
  }

  async get_page_errors(): Promise<ToolResult> {
    const errors = await this.engine.getPageErrors();
    return { ok: true, errors, count: errors.length };
  }

  async browser_status(): Promise<ToolResult> {
    return this.engine.status();
  }

  async browser_start(): Promise<ToolResult> {
    return this.engine.launch();
  }

  async browser_stop(): Promise<ToolResult> {
    return this.engine.close();
  }

  private resolveLocator(page: Page, ref?: string, selector?: string): Locator {
    if (ref) {
      let normalized = ref;
      if (normalized.startsWith("@")) {
        normalized = normalized.slice(1);
      } else if (normalized.startsWith("ref=")) {
        normalized = normalized.slice(4);
      }

      if (/^e\d+$/.test(normalized)) {
        const refData = this.lastSnapshotRefs[normalized];
        if (!refData) {
          throw new Error(`Unknown ref "${normalized}". Run a new snapshot and use a ref from that snapshot.`);
        }

        let locator = refData.name
          ? page.getByRole(refData.role as any, { name: refData.name, exact: true })
          : page.getByRole(refData.role as any);

        if (typeof refData.nth === "number" && refData.nth > 0) {
          locator = locator.nth(refData.nth);
        }
        return locator;
      }

      return page.locator(`aria-ref=${normalized}`);
    }

    if (selector) {
      return page.locator(selector);
    }

    throw new Error("ref ya selector mein se ek dena zaroori hai.");
  }

  private friendlyError(error: unknown, target?: string): string {
    const message = String((error as any)?.message ?? error);
    if (message.includes("Timeout") && target) {
      return `Element "${target}" not found or not interactable within timeout. Check if the ref is correct by running a new snapshot.`;
    }
    if (message.toLowerCase().includes("strict mode violation")) {
      return `Multiple elements match "${target}". Use a more specific ref or selector.`;
    }
    if (target) {
      return `Action failed on "${target}": ${message}`;
    }
    return message;
  }
}
