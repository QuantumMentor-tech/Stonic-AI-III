import fs from "node:fs/promises";
import path from "node:path";
import { exec } from "node:child_process";
import { promisify } from "node:util";

import type { ToolResult } from "./types";

const execAsync = promisify(exec);

export class DesktopTools {
  private readonly cwd: string;

  constructor(cwd = process.cwd()) {
    this.cwd = cwd;
  }

  async run_terminal_command({
    command,
    timeout_sec = 30,
    cwd
  }: {
    command: string;
    timeout_sec?: number;
    cwd?: string;
  }): Promise<ToolResult> {
    const execDir = cwd ?? this.cwd;
    try {
      const { stdout, stderr } = await execAsync(command, {
        cwd: execDir,
        timeout: timeout_sec * 1000,
        windowsHide: true,
        maxBuffer: 1024 * 1024
      });
      return {
        ok: true,
        action: "run_command",
        command,
        stdout: stdout.slice(0, 50000),
        stderr: stderr.slice(0, 10000),
        exit_code: 0
      };
    } catch (error: any) {
      if (error?.killed && String(error?.signal ?? "").toLowerCase() === "sigterm") {
        return { ok: false, error: `Command '${command}' timed out after ${timeout_sec} seconds.` };
      }
      return {
        ok: false,
        action: "run_command",
        command,
        stdout: String(error?.stdout ?? "").slice(0, 50000),
        stderr: String(error?.stderr ?? error?.message ?? error).slice(0, 10000),
        exit_code: typeof error?.code === "number" ? error.code : 1,
        error: String(error?.message ?? error)
      };
    }
  }

  async read_file({ path: targetPath }: { path: string }): Promise<ToolResult> {
    try {
      const fullPath = this.resolvePath(targetPath);
      const content = await fs.readFile(fullPath, "utf8");
      return {
        ok: true,
        action: "read_file",
        path: fullPath,
        content: content.slice(0, 50000),
        size_bytes: content.length
      };
    } catch (error: any) {
      return { ok: false, error: String(error?.message ?? error) };
    }
  }

  async write_file({
    path: targetPath,
    content,
    mode = "w"
  }: {
    path: string;
    content: string;
    mode?: "w" | "a";
  }): Promise<ToolResult> {
    try {
      const fullPath = this.resolvePath(targetPath);
      await fs.mkdir(path.dirname(fullPath), { recursive: true });
      if (mode === "a") {
        await fs.appendFile(fullPath, content, "utf8");
      } else {
        await fs.writeFile(fullPath, content, "utf8");
      }
      return {
        ok: true,
        action: "write_file",
        path: fullPath,
        mode,
        bytes_written: content.length
      };
    } catch (error: any) {
      return { ok: false, error: String(error?.message ?? error) };
    }
  }

  async list_directory({ path: targetPath = "." }: { path?: string } = {}): Promise<ToolResult> {
    try {
      const fullPath = this.resolvePath(targetPath);
      const directoryEntries = await fs.readdir(fullPath, { withFileTypes: true });
      const items = await Promise.all(
        directoryEntries.slice(0, 100).map(async (entry) => {
          const entryPath = path.join(fullPath, entry.name);
          const stats = entry.isDirectory() ? null : await fs.stat(entryPath);
          return {
            name: entry.name,
            type: entry.isDirectory() ? "directory" : "file",
            size: stats?.size ?? 0
          };
        })
      );

      return {
        ok: true,
        action: "list_directory",
        path: fullPath,
        items,
        total_items: directoryEntries.length
      };
    } catch (error: any) {
      return { ok: false, error: String(error?.message ?? error) };
    }
  }

  async pyautogui_control({
    command,
    x,
    y,
    button = "left",
    clicks = 1,
    text,
    keys
  }: {
    command: "move" | "click" | "drag" | "type" | "press" | "hotkey" | "scroll";
    x?: number;
    y?: number;
    button?: "left" | "right" | "middle";
    clicks?: number;
    text?: string;
    keys?: string[];
  }): Promise<ToolResult> {
    const nut = await loadNutJs();
    if (!nut) {
      return { ok: false, error: "nut.js is not installed. Run npm install to enable native desktop automation." };
    }

    try {
      const currentPosition = await readMousePosition(nut);

      if (command === "move") {
        if (x == null || y == null) {
          return { ok: false, error: "x and y coordinates required for move" };
        }
        await nut.mouse.setPosition(new nut.Point(x, y));
      } else if (command === "click") {
        if (x != null && y != null) {
          await nut.mouse.setPosition(new nut.Point(x, y));
        }
        for (let count = 0; count < clicks; count += 1) {
          await nut.mouse.click(resolveMouseButton(nut, button));
        }
      } else if (command === "drag") {
        if (x == null || y == null) {
          return { ok: false, error: "x and y coordinates required for drag" };
        }
        await nut.mouse.drag([new nut.Point(x, y)]);
      } else if (command === "type") {
        if (!text) {
          return { ok: false, error: "text required for type command" };
        }
        await nut.keyboard.type(text);
      } else if (command === "press") {
        if (!keys?.length) {
          return { ok: false, error: "keys list required for press command (e.g. ['enter'])" };
        }
        for (const key of keys) {
          await nut.keyboard.type(resolveKeyboardKey(nut, key));
        }
      } else if (command === "hotkey") {
        if (!keys?.length) {
          return { ok: false, error: "keys required for hotkey (e.g. ['ctrl', 'c'])" };
        }
        const resolvedKeys = keys.map((key) => resolveKeyboardKey(nut, key));
        await nut.keyboard.pressKey(...resolvedKeys);
        await nut.keyboard.releaseKey(...resolvedKeys.reverse());
      } else if (command === "scroll") {
        if (y == null) {
          return { ok: false, error: "y required for scroll amount (+up, -down)" };
        }
        if (y < 0 && typeof nut.mouse.scrollDown === "function") {
          await nut.mouse.scrollDown(Math.abs(y));
        } else if (typeof nut.mouse.scrollUp === "function") {
          await nut.mouse.scrollUp(y);
        } else {
          return { ok: false, error: "Scroll is not supported by this nut.js build." };
        }
      } else {
        return { ok: false, error: `Unknown pyautogui command: ${command}` };
      }

      const endPosition = await readMousePosition(nut);
      return {
        ok: true,
        action: `pyautogui_${command}`,
        mouse_pos: {
          x: endPosition?.x ?? currentPosition?.x ?? null,
          y: endPosition?.y ?? currentPosition?.y ?? null
        }
      };
    } catch (error: any) {
      return { ok: false, error: `nut.js error: ${String(error?.message ?? error)}` };
    }
  }

  private resolvePath(targetPath: string): string {
    return path.isAbsolute(targetPath) ? targetPath : path.resolve(this.cwd, targetPath);
  }
}

async function loadNutJs(): Promise<any | null> {
  const candidates = ["@nut-tree-fork/nut-js", "@nut-tree/nut-js"];
  for (const candidate of candidates) {
    try {
      return await import(candidate);
    } catch {
      // try next candidate
    }
  }
  return null;
}

async function readMousePosition(nut: any): Promise<{ x: number; y: number } | null> {
  try {
    if (typeof nut.mouse.getPosition === "function") {
      return await nut.mouse.getPosition();
    }
  } catch {
    return null;
  }
  return null;
}

function resolveMouseButton(nut: any, button: string): any {
  const key = button.toUpperCase();
  return nut.Button?.[key] ?? nut.Button?.LEFT;
}

function resolveKeyboardKey(nut: any, key: string): any {
  const normalized = key.replace(/\+/g, "_").replace(/-/g, "_").replace(/\s+/g, "_");
  const candidates = [
    normalized,
    normalized.toUpperCase(),
    normalized[0]?.toUpperCase() + normalized.slice(1).toLowerCase(),
    `Left${normalized[0]?.toUpperCase() + normalized.slice(1).toLowerCase()}`
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (nut.Key?.[candidate] !== undefined) {
      return nut.Key[candidate];
    }
  }

  if (key.length === 1 && nut.Key?.[key.toUpperCase()] !== undefined) {
    return nut.Key[key.toUpperCase()];
  }

  return nut.Key?.Enter ?? key;
}
