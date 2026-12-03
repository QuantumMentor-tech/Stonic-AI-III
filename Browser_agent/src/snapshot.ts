import type { Locator, Page } from "playwright";

import type { RoleRef, SnapshotResult } from "./types";

const INTERACTIVE_ROLES = new Set([
  "button",
  "checkbox",
  "combobox",
  "link",
  "listbox",
  "menuitem",
  "menuitemcheckbox",
  "menuitemradio",
  "option",
  "radio",
  "searchbox",
  "slider",
  "spinbutton",
  "switch",
  "tab",
  "textbox",
  "treeitem"
]);

const CONTENT_ROLES = new Set([
  "article",
  "cell",
  "columnheader",
  "gridcell",
  "heading",
  "listitem",
  "main",
  "navigation",
  "region",
  "rowheader"
]);

const STRUCTURAL_ROLES = new Set([
  "application",
  "directory",
  "document",
  "generic",
  "grid",
  "group",
  "ignored",
  "list",
  "menu",
  "menubar",
  "none",
  "presentation",
  "row",
  "rowgroup",
  "table",
  "tablist",
  "toolbar",
  "tree",
  "treegrid"
]);

export async function getPageSnapshot(
  page: Page,
  {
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
  } = {}
): Promise<SnapshotResult> {
  let ariaText = "";

  try {
    const locator = resolveSnapshotLocator(page, selector, frame_selector);
    ariaText = await (locator as any).ariaSnapshot();
  } catch {
    ariaText = await fallbackAriaSnapshot(page, selector);
  }

  if (!ariaText) {
    return {
      snapshot: "(empty page)",
      refs: {},
      stats: { lines: 0, chars: 0, refs: 0, interactive: 0 }
    };
  }

  return buildRoleSnapshotFromAriaSnapshot(ariaText, {
    interactive_only,
    compact,
    max_depth
  });
}

export async function getPageText(page: Page, max_chars = 50000): Promise<string> {
  try {
    const text = await page.evaluate(() => {
      const element = document.body || document.documentElement;
      try {
        return String(element && "innerText" in element ? (element as HTMLElement).innerText ?? "" : "");
      } catch {
        return "";
      }
    });

    if (text && text.length > max_chars) {
      return `${text.slice(0, max_chars)}\n\n[...TRUNCATED]`;
    }
    return text || "(empty page)";
  } catch {
    return "(failed to get page text)";
  }
}

export async function getPageHtml(
  page: Page,
  selector?: string,
  max_chars = 100000
): Promise<string> {
  try {
    const html = await page.evaluate((selectedSelector) => {
      const picked = selectedSelector ? document.querySelector(selectedSelector) : null;
      const element = picked || document.documentElement;
      try {
        return String(element && "outerHTML" in element ? (element as HTMLElement).outerHTML ?? "" : "");
      } catch {
        return "";
      }
    }, selector ?? null);

    if (html && html.length > max_chars) {
      return `${html.slice(0, max_chars)}\n<!-- ...truncated... -->`;
    }
    return html || "(empty page)";
  } catch {
    return "(failed to get page HTML)";
  }
}

export async function querySelectorAll(
  page: Page,
  selector: string,
  limit = 20,
  max_text_chars = 500
): Promise<Array<Record<string, any>>> {
  try {
    const results = await page.evaluate(
      ({ selectorValue, limitValue, maxText }) => {
        const elements = Array.from(document.querySelectorAll(selectorValue)).slice(0, limitValue);
        return elements.map((element, index) => {
          const typedElement = element as HTMLInputElement & HTMLAnchorElement;
          const tag = (element.tagName || "").toLowerCase();
          const id = element.id ? String(element.id) : undefined;
          const className = element.className ? String(element.className).slice(0, 300) : undefined;
          let text = "";
          try {
            text = String((element as HTMLElement).innerText || "").trim();
          } catch {
            text = "";
          }
          if (text.length > maxText) {
            text = `${text.slice(0, maxText)}...`;
          }
          const value =
            typedElement.value !== undefined && typedElement.value !== null
              ? String(typedElement.value).slice(0, 500)
              : undefined;
          const href =
            typedElement.href !== undefined && typedElement.href !== null ? String(typedElement.href) : undefined;

          return {
            index: index + 1,
            tag,
            ...(id ? { id } : {}),
            ...(className ? { className } : {}),
            ...(text ? { text } : {}),
            ...(value ? { value } : {}),
            ...(href ? { href } : {})
          };
        });
      },
      {
        selectorValue: selector,
        limitValue: limit,
        maxText: max_text_chars
      }
    );

    return results ?? [];
  } catch {
    return [];
  }
}

export function buildRoleSnapshotFromAriaSnapshot(
  ariaText: string,
  {
    interactive_only = false,
    compact = true,
    max_depth
  }: {
    interactive_only?: boolean;
    compact?: boolean;
    max_depth?: number;
  } = {}
): SnapshotResult {
  const lines = ariaText.split("\n");
  const refs: Record<string, RoleRef> = {};
  const resultLines: string[] = [];
  let counter = 0;
  let interactiveCount = 0;
  const roleCounts = new Map<string, number>();

  for (const line of lines) {
    const depth = getIndentLevel(line);
    if (typeof max_depth === "number" && depth > max_depth) {
      continue;
    }

    const parsed = parseAriaLine(line);
    if (!parsed) {
      if (!interactive_only) {
        resultLines.push(line);
      }
      continue;
    }

    const { role, name, prefix, suffix } = parsed;
    const roleLower = role.toLowerCase();
    const isInteractive = INTERACTIVE_ROLES.has(roleLower);
    const isContent = CONTENT_ROLES.has(roleLower);
    const isStructural = STRUCTURAL_ROLES.has(roleLower);

    if (interactive_only && !isInteractive) {
      continue;
    }

    if (compact && isStructural && !name) {
      continue;
    }

    const shouldHaveRef = isInteractive || (isContent && Boolean(name));
    if (!shouldHaveRef) {
      resultLines.push(line);
      continue;
    }

    counter += 1;
    const ref = `e${counter}`;
    const key = `${roleLower}:${name ?? ""}`;
    const nth = roleCounts.get(key) ?? 0;
    roleCounts.set(key, nth + 1);

    refs[ref] = {
      role: roleLower,
      ...(name ? { name } : {}),
      ...(nth > 0 ? { nth } : {})
    };

    if (isInteractive) {
      interactiveCount += 1;
    }

    let enhanced = `${prefix}${role}`;
    if (name) {
      enhanced += ` "${name}"`;
    }
    enhanced += ` [ref=${ref}]`;
    if (nth > 0) {
      enhanced += ` [nth=${nth}]`;
    }
    if (suffix) {
      enhanced += suffix;
    }
    resultLines.push(enhanced);
  }

  let snapshot = resultLines.join("\n") || "(empty)";
  if (compact && !interactive_only) {
    snapshot = compactTree(snapshot);
  }

  return {
    snapshot,
    refs,
    stats: {
      lines: resultLines.length,
      chars: snapshot.length,
      refs: Object.keys(refs).length,
      interactive: interactiveCount
    }
  };
}

function resolveSnapshotLocator(page: Page, selector?: string, frame_selector?: string): Locator {
  if (frame_selector && selector) {
    return page.frameLocator(frame_selector).locator(selector);
  }
  if (frame_selector) {
    return page.frameLocator(frame_selector).locator(":root");
  }
  if (selector) {
    return page.locator(selector);
  }
  return page.locator(":root");
}

function parseAriaLine(line: string): { role: string; name?: string; prefix: string; suffix: string } | null {
  const match = /^(\s*-\s*)(\w+)(?:\s+"([^"]*)")?(.*)$/.exec(line);
  if (!match) {
    return null;
  }

  const [, prefix, role, name, suffix] = match;
  if (role.startsWith("/")) {
    return null;
  }

  return { role, name, prefix, suffix };
}

function getIndentLevel(line: string): number {
  const match = /^(\s*)/.exec(line);
  return match ? Math.floor(match[1].length / 2) : 0;
}

function compactTree(tree: string): string {
  const lines = tree.split("\n");
  const result: string[] = [];

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (line.includes("[ref=")) {
      result.push(line);
      continue;
    }
    if (line.includes(":") && !line.trimEnd().endsWith(":")) {
      result.push(line);
      continue;
    }

    const currentIndent = getIndentLevel(line);
    let hasRelevantChildren = false;

    for (let innerIndex = index + 1; innerIndex < lines.length; innerIndex += 1) {
      const childIndent = getIndentLevel(lines[innerIndex]);
      if (childIndent <= currentIndent) {
        break;
      }
      if (lines[innerIndex].includes("[ref=")) {
        hasRelevantChildren = true;
        break;
      }
    }

    if (hasRelevantChildren) {
      result.push(line);
    }
  }

  return result.join("\n");
}

async function fallbackAriaSnapshot(page: Page, selector?: string): Promise<string> {
  try {
    const result = await page.evaluate((selectedSelector) => {
      const maxNodes = 500;
      const maxText = 220;
      const nodes: string[] = [];
      const root = selectedSelector ? document.querySelector(selectedSelector) : document.documentElement;

      if (!root) {
        return "";
      }

      const stack: Array<{ element: Element; depth: number }> = [{ element: root, depth: 0 }];
      while (stack.length && nodes.length < maxNodes) {
        const current = stack.pop();
        if (!current) {
          break;
        }

        const { element, depth } = current;
        const tag = (element.tagName || "").toLowerCase();
        const role = element.getAttribute("role") || "";
        const name = element.getAttribute("aria-label") || "";
        let text = "";
        try {
          text = String((element as HTMLElement).innerText || "").trim();
        } catch {
          text = "";
        }

        if (text.length > maxText) {
          text = `${text.slice(0, maxText)}...`;
        }

        let line = `${"  ".repeat(depth)}- ${role || tag}`;
        if (name) {
          line += ` "${name}"`;
        } else if (text && text.length < 80 && !text.includes("\n")) {
          line += ` "${text}"`;
        }

        nodes.push(line);

        const children = Array.from(element.children);
        for (let index = children.length - 1; index >= 0; index -= 1) {
          stack.push({ element: children[index], depth: depth + 1 });
        }
      }

      return nodes.join("\n");
    }, selector ?? null);

    return result || "";
  } catch {
    return "";
  }
}
