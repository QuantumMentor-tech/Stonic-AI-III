"""
ARIA Snapshot System — Page ko text-based format mein samjho.
Inspired by OpenClaw's pw-role-snapshot.ts, snapshot-roles.ts, pw-tools-core.snapshot.ts

Yeh system page ka accessibility tree extract karta hai aur har
interactive element ko ek unique ref (e1, e2, e3...) assign karta hai.
Agent in refs ko use karke elements ke saath interact kar sakta hai.
"""

from typing import Optional


# ─── Role Classification (OpenClaw ke snapshot-roles.ts se) ───

INTERACTIVE_ROLES = {
    "button", "checkbox", "combobox", "link", "listbox",
    "menuitem", "menuitemcheckbox", "menuitemradio", "option",
    "radio", "searchbox", "slider", "spinbutton", "switch",
    "tab", "textbox", "treeitem",
}

CONTENT_ROLES = {
    "article", "cell", "columnheader", "gridcell", "heading",
    "listitem", "main", "navigation", "region", "rowheader",
}

STRUCTURAL_ROLES = {
    "application", "directory", "document", "generic", "grid",
    "group", "ignored", "list", "menu", "menubar", "none",
    "presentation", "row", "rowgroup", "table", "tablist",
    "toolbar", "tree", "treegrid",
}


class RoleRef:
    """Ek element ka ref — role, name, aur optional nth index."""

    def __init__(self, role: str, name: Optional[str] = None, nth: Optional[int] = None):
        self.role = role
        self.name = name
        self.nth = nth

    def to_dict(self) -> dict:
        d = {"role": self.role}
        if self.name:
            d["name"] = self.name
        if self.nth is not None:
            d["nth"] = self.nth
        return d


class SnapshotResult:
    """Snapshot ka result — formatted text + ref map."""

    def __init__(self, snapshot_text: str, refs: dict[str, RoleRef], stats: dict):
        self.snapshot_text = snapshot_text
        self.refs = refs
        self.stats = stats

    def to_dict(self) -> dict:
        return {
            "snapshot": self.snapshot_text,
            "refs": {k: v.to_dict() for k, v in self.refs.items()},
            "stats": self.stats,
        }


async def get_page_snapshot(
    page,
    interactive_only: bool = False,
    compact: bool = True,
    max_depth: Optional[int] = None,
    selector: Optional[str] = None,
    frame_selector: Optional[str] = None,
) -> SnapshotResult:
    """
    Page ka ARIA snapshot lo — OpenClaw ke snapshotRoleViaPlaywright() se inspired.
    Playwright ke ariaSnapshot() use karta hai, pher refs assign karta hai.
    """
    try:
        if frame_selector and selector:
            locator = page.frame_locator(frame_selector).locator(selector)
        elif frame_selector:
            locator = page.frame_locator(frame_selector).locator(":root")
        elif selector:
            locator = page.locator(selector)
        else:
            locator = page.locator(":root")

        aria_text = await locator.aria_snapshot()
    except Exception as e:
        # Fallback: manual accessibility tree extract via JS
        aria_text = await _fallback_aria_snapshot(page, selector)

    if not aria_text:
        return SnapshotResult("(empty page)", {}, {"lines": 0, "chars": 0, "refs": 0, "interactive": 0})

    # Parse and build refs — OpenClaw ke buildRoleSnapshotFromAriaSnapshot() se inspired
    return _build_role_snapshot(aria_text, interactive_only, compact, max_depth)


async def get_page_text(page, max_chars: int = 50000) -> str:
    """Page ka readable text content return karo — OpenClaw ke getDomText() se inspired."""
    try:
        text = await page.evaluate("""() => {
            const el = document.body || document.documentElement;
            try { return String(el && el.innerText ? el.innerText : ''); } catch { return ''; }
        }""")
        if text and len(text) > max_chars:
            text = text[:max_chars] + "\n\n[...TRUNCATED]"
        return text or "(empty page)"
    except Exception:
        return "(failed to get page text)"


async def get_page_html(page, selector: Optional[str] = None, max_chars: int = 100000) -> str:
    """Page ka HTML content return karo — OpenClaw ke getDomText(format='html') se inspired."""
    try:
        js = f"""() => {{
            const sel = {repr(selector) if selector else 'null'};
            const pick = sel ? document.querySelector(sel) : null;
            const el = pick || document.documentElement;
            try {{ return String(el && el.outerHTML ? el.outerHTML : ''); }} catch {{ return ''; }}
        }}"""
        html = await page.evaluate(js)
        if html and len(html) > max_chars:
            html = html[:max_chars] + "\n<!-- ...truncated... -->"
        return html or "(empty page)"
    except Exception:
        return "(failed to get page HTML)"


async def query_selector_all(
    page,
    selector: str,
    limit: int = 20,
    max_text_chars: int = 500,
) -> list[dict]:
    """
    CSS selector se elements query karo — OpenClaw ke querySelector() se inspired.
    """
    try:
        results = await page.evaluate(f"""() => {{
            const sel = {repr(selector)};
            const lim = {limit};
            const maxText = {max_text_chars};
            const els = Array.from(document.querySelectorAll(sel)).slice(0, lim);
            return els.map((el, i) => {{
                const tag = (el.tagName || '').toLowerCase();
                const id = el.id ? String(el.id) : undefined;
                const className = el.className ? String(el.className).slice(0, 300) : undefined;
                let text = '';
                try {{ text = String(el.innerText || '').trim(); }} catch {{}}
                if (maxText && text.length > maxText) text = text.slice(0, maxText) + '…';
                const value = (el.value !== undefined && el.value !== null) ? String(el.value).slice(0, 500) : undefined;
                const href = (el.href !== undefined && el.href !== null) ? String(el.href) : undefined;
                return {{
                    index: i + 1,
                    tag,
                    ...(id ? {{ id }} : {{}}),
                    ...(className ? {{ className }} : {{}}),
                    ...(text ? {{ text }} : {{}}),
                    ...(value ? {{ value }} : {{}}),
                    ...(href ? {{ href }} : {{}}),
                }};
            }});
        }}""")
        return results or []
    except Exception:
        return []


# ─── Internal Helpers ───

def _build_role_snapshot(
    aria_text: str,
    interactive_only: bool,
    compact: bool,
    max_depth: Optional[int],
) -> SnapshotResult:
    """
    ARIA snapshot parse karke refs assign karo.
    OpenClaw ke buildRoleSnapshotFromAriaSnapshot() se inspired.
    """
    lines = aria_text.split("\n")
    refs: dict[str, RoleRef] = {}
    result_lines: list[str] = []
    counter = 0
    role_counts: dict[str, int] = {}  # "role:name" → count
    interactive_count = 0

    for line in lines:
        depth = _get_indent_level(line)

        # Max depth filter
        if max_depth is not None and depth > max_depth:
            continue

        # Parse the line
        parsed = _parse_aria_line(line)
        if not parsed:
            if not interactive_only:
                result_lines.append(line)
            continue

        role, name, prefix, suffix = parsed
        role_lower = role.lower()

        is_interactive = role_lower in INTERACTIVE_ROLES
        is_content = role_lower in CONTENT_ROLES
        is_structural = role_lower in STRUCTURAL_ROLES

        # Interactive-only filter
        if interactive_only and not is_interactive:
            continue

        # Compact mode: skip unnamed structural
        if compact and is_structural and not name:
            continue

        # Assign ref if interactive or named content
        should_have_ref = is_interactive or (is_content and name)
        if should_have_ref:
            counter += 1
            ref = f"e{counter}"
            key = f"{role_lower}:{name or ''}"
            nth = role_counts.get(key, 0)
            role_counts[key] = nth + 1

            refs[ref] = RoleRef(role=role_lower, name=name, nth=nth if nth > 0 else None)

            if is_interactive:
                interactive_count += 1

            # Build enhanced line
            enhanced = f"{prefix}{role}"
            if name:
                enhanced += f' "{name}"'
            enhanced += f" [ref={ref}]"
            if nth > 0:
                enhanced += f" [nth={nth}]"
            if suffix:
                enhanced += suffix
            result_lines.append(enhanced)
        else:
            result_lines.append(line)

    snapshot_text = "\n".join(result_lines) or "(empty)"

    # Compact tree: remove branches without refs
    if compact and not interactive_only:
        snapshot_text = _compact_tree(snapshot_text)

    stats = {
        "lines": len(result_lines),
        "chars": len(snapshot_text),
        "refs": len(refs),
        "interactive": interactive_count,
    }

    return SnapshotResult(snapshot_text, refs, stats)


def _parse_aria_line(line: str):
    """Parse '  - role "name" ...' format line."""
    import re
    match = re.match(r'^(\s*-\s*)(\w+)(?:\s+"([^"]*)")?(.*)$', line)
    if not match:
        return None
    prefix, role, name, suffix = match.groups()
    if role.startswith("/"):
        return None
    return role, name, prefix, suffix


def _get_indent_level(line: str) -> int:
    """Indentation level — har 2 spaces = 1 level."""
    import re
    match = re.match(r'^(\s*)', line)
    return len(match.group(1)) // 2 if match else 0


def _compact_tree(tree: str) -> str:
    """
    Structural elements remove karo agar unke andar koi ref nahi hai.
    OpenClaw ke compactTree() se inspired.
    """
    lines = tree.split("\n")
    result = []

    for i, line in enumerate(lines):
        # Lines with refs: always keep
        if "[ref=" in line:
            result.append(line)
            continue
        # Lines with text content: keep
        if ":" in line and not line.rstrip().endswith(":"):
            result.append(line)
            continue

        # Check if this structural line has any children with refs
        current_indent = _get_indent_level(line)
        has_relevant_children = False
        for j in range(i + 1, len(lines)):
            child_indent = _get_indent_level(lines[j])
            if child_indent <= current_indent:
                break
            if "[ref=" in lines[j]:
                has_relevant_children = True
                break

        if has_relevant_children:
            result.append(line)

    return "\n".join(result)


async def _fallback_aria_snapshot(page, selector: Optional[str] = None) -> str:
    """
    Fallback: Agar Playwright ke ariaSnapshot() fail ho to
    manually accessibility tree banao via JS.
    OpenClaw ke snapshotDom() se inspired.
    """
    try:
        result = await page.evaluate(f"""() => {{
            const maxNodes = 500;
            const maxText = 220;
            const nodes = [];
            const sel = {repr(selector) if selector else 'null'};
            const root = sel ? document.querySelector(sel) : document.documentElement;
            if (!root) return '';
            const stack = [{{ el: root, depth: 0 }}];
            while (stack.length && nodes.length < maxNodes) {{
                const cur = stack.pop();
                const el = cur.el;
                if (!el || el.nodeType !== 1) continue;
                const tag = (el.tagName || '').toLowerCase();
                const role = el.getAttribute && el.getAttribute('role') || '';
                const name = el.getAttribute && el.getAttribute('aria-label') || '';
                let text = '';
                try {{ text = String(el.innerText || '').trim(); }} catch {{}}
                if (maxText && text.length > maxText) text = text.slice(0, maxText) + '…';

                const indent = '  '.repeat(cur.depth);
                let line = indent + '- ' + (role || tag);
                if (name) line += ' "' + name + '"';
                else if (text && text.length < 80 && !text.includes('\\n'))
                    line += ' "' + text + '"';

                nodes.push(line);
                const children = el.children ? Array.from(el.children) : [];
                for (let i = children.length - 1; i >= 0; i--) {{
                    stack.push({{ el: children[i], depth: cur.depth + 1 }});
                }}
            }}
            return nodes.join('\\n');
        }}""")
        return result or ""
    except Exception:
        return ""
