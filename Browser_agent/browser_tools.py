"""
Browser Tools — 100% COMPLETE tool set from OpenClaw.
Inspired by OpenClaw's browser-tool.ts, browser-tool.actions.ts,
pw-tools-core.interactions.ts, pw-tools-core.downloads.ts,
pw-tools-core.state.ts, pw-tools-core.storage.ts,
pw-tools-core.snapshot.ts, client-actions-core.ts

Agent ke paas ye saray tools available hain browser mein kaam karne ke liye.
"""

import asyncio
import json
import os
import time
from typing import Any, Optional

from browser_engine import BrowserEngine
from snapshot import (
    get_page_html,
    get_page_snapshot,
    get_page_text,
    query_selector_all,
)
from security import is_dangerous_action, wrap_external_content


class BrowserTools:
    """
    Complete browser tool set — OpenClaw ke 100% tools.
    Har tool ek dict return karta hai with result.
    """

    def __init__(self, engine: BrowserEngine):
        self.engine = engine
        self._last_snapshot_refs: dict = {}  # Current page ke refs store

    # ════════════════════════════════════════════════════
    # 1. NAVIGATION TOOLS
    # ════════════════════════════════════════════════════

    async def navigate(self, url: str, timeout_ms: int = 30000) -> dict:
        """URL par jaao. OpenClaw ke navigateViaPlaywright() se inspired."""
        result = await self.engine.navigate(url, timeout_ms)
        return result

    async def go_back(self) -> dict:
        """Browser back jaao."""
        page = await self.engine.get_active_page()
        try:
            await page.go_back(timeout=10000)
            return {"ok": True, "url": page.url, "title": await page.title()}
        except Exception as e:
            return {"ok": False, "error": str(e)}

    async def go_forward(self) -> dict:
        """Browser forward jaao."""
        page = await self.engine.get_active_page()
        try:
            await page.go_forward(timeout=10000)
            return {"ok": True, "url": page.url, "title": await page.title()}
        except Exception as e:
            return {"ok": False, "error": str(e)}

    async def reload(self) -> dict:
        """Page reload karo."""
        page = await self.engine.get_active_page()
        try:
            await page.reload(timeout=15000)
            return {"ok": True, "url": page.url, "title": await page.title()}
        except Exception as e:
            return {"ok": False, "error": str(e)}

    # ════════════════════════════════════════════════════
    # 2. INTERACTION TOOLS (click, type, press, hover, drag, select, fill)
    # ════════════════════════════════════════════════════

    async def click(
        self,
        ref: Optional[str] = None,
        selector: Optional[str] = None,
        double_click: bool = False,
        button: str = "left",
        modifiers: Optional[list[str]] = None,
        delay_ms: int = 0,
        timeout_ms: int = 8000,
    ) -> dict:
        """
        Element click karo — ref ya selector se.
        OpenClaw ke clickViaPlaywright() se inspired.
        """
        page = await self.engine.get_active_page()
        locator = self._resolve_locator(page, ref, selector)

        try:
            if delay_ms > 0:
                await locator.hover(timeout=timeout_ms)
                await asyncio.sleep(delay_ms / 1000)

            click_opts = {"timeout": timeout_ms}
            if button != "left":
                click_opts["button"] = button
            if modifiers:
                click_opts["modifiers"] = modifiers

            if double_click:
                await locator.dblclick(**click_opts)
            else:
                await locator.click(**click_opts)

            return {"ok": True, "action": "click", "target": ref or selector}
        except Exception as e:
            return {"ok": False, "error": self._friendly_error(e, ref or selector)}

    async def type_text(
        self,
        text: str,
        ref: Optional[str] = None,
        selector: Optional[str] = None,
        submit: bool = False,
        slowly: bool = False,
        timeout_ms: int = 8000,
    ) -> dict:
        """
        Text field mein type karo — OpenClaw ke typeViaPlaywright() se inspired.
        slowly=True: human-like typing with delay
        submit=True: Enter press after typing
        """
        page = await self.engine.get_active_page()
        locator = self._resolve_locator(page, ref, selector)

        try:
            if slowly:
                await locator.click(timeout=timeout_ms)
                await locator.type(text, timeout=timeout_ms, delay=75)
            else:
                await locator.fill(text, timeout=timeout_ms)

            if submit:
                await locator.press("Enter", timeout=timeout_ms)

            return {"ok": True, "action": "type", "text": text[:100], "submit": submit}
        except Exception as e:
            return {"ok": False, "error": self._friendly_error(e, ref or selector)}

    async def press_key(self, key: str, delay_ms: int = 0) -> dict:
        """
        Keyboard key press — OpenClaw ke pressKeyViaPlaywright() se inspired.
        Examples: Enter, Tab, Escape, ArrowDown, Control+a, etc.
        """
        page = await self.engine.get_active_page()
        try:
            await page.keyboard.press(key, delay=max(0, delay_ms))
            return {"ok": True, "action": "press", "key": key}
        except Exception as e:
            return {"ok": False, "error": str(e)}

    async def hover(
        self,
        ref: Optional[str] = None,
        selector: Optional[str] = None,
        timeout_ms: int = 8000,
    ) -> dict:
        """Element par hover karo — OpenClaw ke hoverViaPlaywright() se inspired."""
        page = await self.engine.get_active_page()
        locator = self._resolve_locator(page, ref, selector)

        try:
            await locator.hover(timeout=timeout_ms)
            return {"ok": True, "action": "hover", "target": ref or selector}
        except Exception as e:
            return {"ok": False, "error": self._friendly_error(e, ref or selector)}

    async def drag(
        self,
        start_ref: Optional[str] = None,
        start_selector: Optional[str] = None,
        end_ref: Optional[str] = None,
        end_selector: Optional[str] = None,
        timeout_ms: int = 8000,
    ) -> dict:
        """
        Element drag karo start se end tak — OpenClaw ke dragViaPlaywright() se inspired.
        """
        page = await self.engine.get_active_page()
        start_loc = self._resolve_locator(page, start_ref, start_selector)
        end_loc = self._resolve_locator(page, end_ref, end_selector)

        try:
            await start_loc.drag_to(end_loc, timeout=timeout_ms)
            return {"ok": True, "action": "drag"}
        except Exception as e:
            return {"ok": False, "error": str(e)}

    async def select_option(
        self,
        values: list[str],
        ref: Optional[str] = None,
        selector: Optional[str] = None,
        timeout_ms: int = 8000,
    ) -> dict:
        """
        Dropdown se option select karo — OpenClaw ke selectOptionViaPlaywright() se inspired.
        """
        page = await self.engine.get_active_page()
        locator = self._resolve_locator(page, ref, selector)

        try:
            await locator.select_option(values, timeout=timeout_ms)
            return {"ok": True, "action": "select", "values": values}
        except Exception as e:
            return {"ok": False, "error": self._friendly_error(e, ref or selector)}

    async def fill_form(self, fields: list[dict], timeout_ms: int = 8000) -> dict:
        """
        Multiple form fields ek saath fill karo.
        OpenClaw ke fillFormViaPlaywright() se inspired.
        fields: [{"ref": "e1", "value": "hello", "type": "text"}, ...]
        type can be: text, checkbox, radio
        """
        page = await self.engine.get_active_page()
        results = []

        for field in fields:
            ref = field.get("ref", "").strip()
            if not ref:
                continue

            field_type = field.get("type", "text")
            value = field.get("value", "")
            locator = self._resolve_locator(page, ref, None)

            try:
                if field_type in ("checkbox", "radio"):
                    checked = value in (True, 1, "1", "true", "True")
                    await locator.set_checked(checked, timeout=timeout_ms)
                else:
                    await locator.fill(str(value), timeout=timeout_ms)
                results.append({"ref": ref, "ok": True})
            except Exception as e:
                results.append({"ref": ref, "ok": False, "error": str(e)})

        return {"ok": True, "action": "fill_form", "results": results}

    async def scroll_into_view(
        self,
        ref: Optional[str] = None,
        selector: Optional[str] = None,
        timeout_ms: int = 20000,
    ) -> dict:
        """Element ko view mein scroll karo — OpenClaw ke scrollIntoViewViaPlaywright() se inspired."""
        page = await self.engine.get_active_page()
        locator = self._resolve_locator(page, ref, selector)

        try:
            await locator.scroll_into_view_if_needed(timeout=timeout_ms)
            return {"ok": True, "action": "scroll_into_view", "target": ref or selector}
        except Exception as e:
            return {"ok": False, "error": self._friendly_error(e, ref or selector)}

    async def scroll_page(self, direction: str = "down", amount: int = 500) -> dict:
        """Page scroll karo — up/down/left/right."""
        page = await self.engine.get_active_page()
        try:
            if direction == "down":
                await page.evaluate(f"window.scrollBy(0, {amount})")
            elif direction == "up":
                await page.evaluate(f"window.scrollBy(0, -{amount})")
            elif direction == "right":
                await page.evaluate(f"window.scrollBy({amount}, 0)")
            elif direction == "left":
                await page.evaluate(f"window.scrollBy(-{amount}, 0)")
            elif direction == "top":
                await page.evaluate("window.scrollTo(0, 0)")
            elif direction == "bottom":
                await page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
            return {"ok": True, "action": "scroll", "direction": direction, "amount": amount}
        except Exception as e:
            return {"ok": False, "error": str(e)}

    async def highlight(
        self,
        ref: Optional[str] = None,
        selector: Optional[str] = None,
    ) -> dict:
        """Element ko highlight karo — OpenClaw ke highlightViaPlaywright() se inspired."""
        page = await self.engine.get_active_page()
        locator = self._resolve_locator(page, ref, selector)
        try:
            await locator.highlight()
            return {"ok": True, "action": "highlight", "target": ref or selector}
        except Exception as e:
            return {"ok": False, "error": str(e)}

    # ════════════════════════════════════════════════════
    # 3. WAIT TOOLS
    # ════════════════════════════════════════════════════

    async def wait_for(
        self,
        time_ms: Optional[int] = None,
        text: Optional[str] = None,
        text_gone: Optional[str] = None,
        selector: Optional[str] = None,
        url: Optional[str] = None,
        load_state: Optional[str] = None,
        js_function: Optional[str] = None,
        timeout_ms: int = 20000,
    ) -> dict:
        """
        Kisi cheez ka wait karo — OpenClaw ke waitForViaPlaywright() se inspired.
        - time_ms: fixed time wait
        - text: wait until text visible
        - text_gone: wait until text disappears
        - selector: wait until CSS selector visible
        - url: wait until URL match
        - load_state: 'load', 'domcontentloaded', 'networkidle'
        - js_function: wait until JS function returns truthy
        """
        page = await self.engine.get_active_page()
        results = {}

        try:
            if time_ms:
                bounded = min(max(0, time_ms), 30000)
                await page.wait_for_timeout(bounded)
                results["waitedMs"] = bounded

            if text:
                await page.get_by_text(text).first.wait_for(state="visible", timeout=timeout_ms)
                results["textFound"] = text

            if text_gone:
                await page.get_by_text(text_gone).first.wait_for(state="hidden", timeout=timeout_ms)
                results["textGone"] = text_gone

            if selector:
                await page.locator(selector).first.wait_for(state="visible", timeout=timeout_ms)
                results["selectorFound"] = selector

            if url:
                await page.wait_for_url(url, timeout=timeout_ms)
                results["urlMatched"] = url

            if load_state:
                await page.wait_for_load_state(load_state, timeout=timeout_ms)
                results["loadState"] = load_state

            if js_function:
                await page.wait_for_function(js_function, timeout=timeout_ms)
                results["jsFunctionReturned"] = True

            return {"ok": True, "action": "wait", **results}
        except Exception as e:
            return {"ok": False, "error": str(e), **results}

    # ════════════════════════════════════════════════════
    # 4. SNAPSHOT / SCREENSHOT / PAGE CONTENT TOOLS
    # ════════════════════════════════════════════════════

    async def snapshot(
        self,
        interactive_only: bool = False,
        compact: bool = True,
        max_depth: Optional[int] = None,
        selector: Optional[str] = None,
        frame_selector: Optional[str] = None,
    ) -> dict:
        """
        ARIA snapshot — page ko text format mein samjho with refs.
        OpenClaw ke snapshotRoleViaPlaywright() se inspired.
        """
        page = await self.engine.get_active_page()
        result = await get_page_snapshot(
            page,
            interactive_only=interactive_only,
            compact=compact,
            max_depth=max_depth,
            selector=selector,
            frame_selector=frame_selector,
        )

        # Store refs for later interaction
        self._last_snapshot_refs = {k: v.to_dict() for k, v in result.refs.items()}

        snapshot_data = result.to_dict()
        snapshot_data["url"] = page.url
        snapshot_data["title"] = await page.title()

        # Wrap with security markers — OpenClaw ka pattern
        snapshot_data["snapshot"] = wrap_external_content(
            snapshot_data["snapshot"], source="browser", include_warning=False
        )

        return snapshot_data

    async def screenshot(
        self,
        full_page: bool = False,
        selector: Optional[str] = None,
        img_type: str = "png",
    ) -> dict:
        """Screenshot lo — OpenClaw ke takeScreenshotViaPlaywright() se inspired."""
        return await self.engine.take_screenshot(
            full_page=full_page, selector=selector, img_type=img_type
        )

    async def get_page_text_content(self, max_chars: int = 50000) -> dict:
        """Page ka text content — OpenClaw ke getDomText(format='text') se inspired."""
        page = await self.engine.get_active_page()
        text = await get_page_text(page, max_chars)
        wrapped = wrap_external_content(text, source="browser", include_warning=False)
        return {"ok": True, "text": wrapped, "url": page.url, "chars": len(text)}

    async def get_page_html_content(
        self,
        selector: Optional[str] = None,
        max_chars: int = 100000,
    ) -> dict:
        """Page ka HTML content — OpenClaw ke getDomText(format='html') se inspired."""
        page = await self.engine.get_active_page()
        html = await get_page_html(page, selector, max_chars)
        return {"ok": True, "html": html[:5000] + "..." if len(html) > 5000 else html, "chars": len(html)}

    async def query_selector(
        self,
        selector: str,
        limit: int = 20,
        max_text_chars: int = 500,
    ) -> dict:
        """CSS selector query — OpenClaw ke querySelector() se inspired."""
        page = await self.engine.get_active_page()
        matches = await query_selector_all(page, selector, limit, max_text_chars)
        return {"ok": True, "matches": matches, "count": len(matches)}

    # ════════════════════════════════════════════════════
    # 5. TAB MANAGEMENT TOOLS
    # ════════════════════════════════════════════════════

    async def open_tab(self, url: str = "about:blank") -> dict:
        """New tab open karo."""
        return await self.engine.open_tab(url)

    async def close_tab(self, index: Optional[int] = None) -> dict:
        """Tab close karo."""
        return await self.engine.close_tab(index)

    async def list_tabs(self) -> dict:
        """Saray tabs list karo."""
        tabs = await self.engine.list_tabs()
        return {"ok": True, "tabs": tabs, "count": len(tabs)}

    async def focus_tab(self, index: int) -> dict:
        """Tab focus karo by index."""
        return await self.engine.focus_tab(index)

    # ════════════════════════════════════════════════════
    # 6. JAVASCRIPT EXECUTION
    # ════════════════════════════════════════════════════

    async def evaluate_js(
        self,
        js_code: str,
        ref: Optional[str] = None,
        timeout_ms: int = 20000,
    ) -> dict:
        """
        JavaScript execute karo page mein — OpenClaw ke evaluateViaPlaywright() se inspired.
        ref diya to us element par evaluate hoga.
        """
        page = await self.engine.get_active_page()
        bounded_timeout = max(1000, min(120000, timeout_ms))

        try:
            if ref:
                locator = self._resolve_locator(page, ref, None)
                # Wrap with timeout for safety
                result = await locator.evaluate(
                    f"""(el) => {{
                        const fn = {js_code};
                        const result = typeof fn === 'function' ? fn(el) : fn;
                        if (result && typeof result.then === 'function') {{
                            return Promise.race([
                                result,
                                new Promise((_, reject) => setTimeout(() => reject(new Error('evaluate timed out after {bounded_timeout}ms')), {bounded_timeout}))
                            ]);
                        }}
                        return result;
                    }}"""
                )
            else:
                result = await page.evaluate(
                    f"""() => {{
                        const fn = {js_code};
                        const result = typeof fn === 'function' ? fn() : fn;
                        if (result && typeof result.then === 'function') {{
                            return Promise.race([
                                result,
                                new Promise((_, reject) => setTimeout(() => reject(new Error('evaluate timed out after {bounded_timeout}ms')), {bounded_timeout}))
                            ]);
                        }}
                        return result;
                    }}"""
                )

            # Serialize result
            if result is None:
                result_str = "null"
            elif isinstance(result, (dict, list)):
                result_str = json.dumps(result, ensure_ascii=False, default=str)[:5000]
            else:
                result_str = str(result)[:5000]

            return {"ok": True, "result": result_str}
        except Exception as e:
            return {"ok": False, "error": str(e)}

    # ════════════════════════════════════════════════════
    # 7. DOWNLOAD TOOLS (OpenClaw ke pw-tools-core.downloads.ts se)
    # ════════════════════════════════════════════════════

    async def wait_for_download(self, timeout_ms: int = 30000) -> dict:
        """
        Download ka wait karo — OpenClaw ke waitForDownloadViaPlaywright() se inspired.
        """
        page = await self.engine.get_active_page()
        try:
            async with page.expect_download(timeout=timeout_ms) as download_info:
                pass  # Will catch the next download
            download = await download_info.value
            save_path = os.path.join(
                self.engine._downloads_dir,
                download.suggested_filename or f"download_{int(time.time())}",
            )
            await download.save_as(save_path)
            return {
                "ok": True,
                "url": download.url,
                "filename": download.suggested_filename,
                "path": save_path,
            }
        except Exception as e:
            return {"ok": False, "error": str(e)}

    async def download_by_click(
        self,
        ref: Optional[str] = None,
        selector: Optional[str] = None,
        timeout_ms: int = 30000,
    ) -> dict:
        """
        Element click karke download trigger karo.
        OpenClaw ke downloadViaPlaywright() se inspired.
        """
        page = await self.engine.get_active_page()
        locator = self._resolve_locator(page, ref, selector)

        try:
            async with page.expect_download(timeout=timeout_ms) as download_info:
                await locator.click(timeout=8000)
            download = await download_info.value
            save_path = os.path.join(
                self.engine._downloads_dir,
                download.suggested_filename or f"download_{int(time.time())}",
            )
            await download.save_as(save_path)
            return {
                "ok": True,
                "url": download.url,
                "filename": download.suggested_filename,
                "path": save_path,
            }
        except Exception as e:
            return {"ok": False, "error": str(e)}

    # ════════════════════════════════════════════════════
    # 8. FILE UPLOAD TOOLS (OpenClaw ke armFileUploadViaPlaywright se)
    # ════════════════════════════════════════════════════

    async def upload_files(
        self,
        file_paths: list[str],
        ref: Optional[str] = None,
        selector: Optional[str] = None,
        timeout_ms: int = 30000,
    ) -> dict:
        """
        File upload karo — OpenClaw ke setInputFilesViaPlaywright() se inspired.
        """
        page = await self.engine.get_active_page()

        # Validate file paths
        valid_paths = [p for p in file_paths if os.path.exists(p)]
        if not valid_paths:
            return {"ok": False, "error": "No valid file paths provided."}

        try:
            if ref or selector:
                locator = self._resolve_locator(page, ref, selector)
                await locator.set_input_files(valid_paths)
                # Dispatch events for compatibility
                try:
                    handle = await locator.element_handle()
                    if handle:
                        await handle.evaluate("""(el) => {
                            el.dispatchEvent(new Event('input', { bubbles: true }));
                            el.dispatchEvent(new Event('change', { bubbles: true }));
                        }""")
                except Exception:
                    pass
            else:
                # Use file chooser
                async with page.expect_file_chooser(timeout=timeout_ms) as fc_info:
                    pass
                file_chooser = await fc_info.value
                await file_chooser.set_files(valid_paths)

            return {"ok": True, "action": "upload", "files": valid_paths}
        except Exception as e:
            return {"ok": False, "error": str(e)}

    # ════════════════════════════════════════════════════
    # 9. DIALOG TOOLS (OpenClaw ke armDialogViaPlaywright se)
    # ════════════════════════════════════════════════════

    async def handle_dialog(
        self,
        accept: bool = True,
        prompt_text: Optional[str] = None,
        timeout_ms: int = 10000,
    ) -> dict:
        """
        Alert/Confirm/Prompt dialog handle karo.
        OpenClaw ke armDialogViaPlaywright() se inspired.
        """
        page = await self.engine.get_active_page()

        dialog_result = {"handled": False}

        async def on_dialog(dialog):
            dialog_result["type"] = dialog.type
            dialog_result["message"] = dialog.message
            if accept:
                await dialog.accept(prompt_text or "")
            else:
                await dialog.dismiss()
            dialog_result["handled"] = True

        page.once("dialog", on_dialog)

        try:
            await asyncio.sleep(timeout_ms / 1000)
        except asyncio.CancelledError:
            pass

        if dialog_result["handled"]:
            return {"ok": True, **dialog_result}
        else:
            page.remove_listener("dialog", on_dialog)
            return {"ok": False, "error": "No dialog appeared within timeout."}

    # ════════════════════════════════════════════════════
    # 10. PDF TOOL (OpenClaw ke pdfViaPlaywright se)
    # ════════════════════════════════════════════════════

    async def save_as_pdf(self, path: Optional[str] = None) -> dict:
        """
        Page ko PDF save karo — OpenClaw ke pdfViaPlaywright() se inspired.
        Note: Only works in headless mode.
        """
        page = await self.engine.get_active_page()
        try:
            save_path = path or os.path.join(
                self.engine._downloads_dir, f"page_{int(time.time())}.pdf"
            )
            await page.pdf(path=save_path, print_background=True)
            return {"ok": True, "path": save_path}
        except Exception as e:
            return {"ok": False, "error": str(e)}

    # ════════════════════════════════════════════════════
    # 11. COOKIE TOOLS (OpenClaw ke pw-tools-core.storage.ts se)
    # ════════════════════════════════════════════════════

    async def get_cookies(self) -> dict:
        """Saari cookies return karo — OpenClaw ke cookiesGetViaPlaywright() se inspired."""
        page = await self.engine.get_active_page()
        try:
            cookies = await page.context.cookies()
            return {"ok": True, "cookies": cookies, "count": len(cookies)}
        except Exception as e:
            return {"ok": False, "error": str(e)}

    async def set_cookie(self, cookie: dict) -> dict:
        """
        Cookie set karo — OpenClaw ke cookiesSetViaPlaywright() se inspired.
        cookie: {name, value, url?, domain?, path?, expires?, httpOnly?, secure?, sameSite?}
        """
        page = await self.engine.get_active_page()
        try:
            if not cookie.get("name") or cookie.get("value") is None:
                return {"ok": False, "error": "cookie name and value are required"}
            if not cookie.get("url") and not (cookie.get("domain") and cookie.get("path")):
                # Default to current page URL
                cookie["url"] = page.url
            await page.context.add_cookies([cookie])
            return {"ok": True, "action": "set_cookie", "name": cookie["name"]}
        except Exception as e:
            return {"ok": False, "error": str(e)}

    async def clear_cookies(self) -> dict:
        """Saari cookies clear karo — OpenClaw ke cookiesClearViaPlaywright() se inspired."""
        page = await self.engine.get_active_page()
        try:
            await page.context.clear_cookies()
            return {"ok": True, "action": "clear_cookies"}
        except Exception as e:
            return {"ok": False, "error": str(e)}

    # ════════════════════════════════════════════════════
    # 12. STORAGE TOOLS (localStorage/sessionStorage)
    #     OpenClaw ke pw-tools-core.storage.ts se
    # ════════════════════════════════════════════════════

    async def get_storage(self, kind: str = "local", key: Optional[str] = None) -> dict:
        """
        localStorage ya sessionStorage se data get karo.
        OpenClaw ke storageGetViaPlaywright() se inspired.
        """
        page = await self.engine.get_active_page()
        try:
            result = await page.evaluate(f"""({{ kind, key }}) => {{
                const store = kind === 'session' ? window.sessionStorage : window.localStorage;
                if (key) {{
                    const value = store.getItem(key);
                    return value === null ? {{}} : {{ [key]: value }};
                }}
                const out = {{}};
                for (let i = 0; i < store.length; i++) {{
                    const k = store.key(i);
                    if (!k) continue;
                    const v = store.getItem(k);
                    if (v !== null) out[k] = v;
                }}
                return out;
            }}""", {"kind": kind, "key": key})
            return {"ok": True, "kind": kind, "values": result}
        except Exception as e:
            return {"ok": False, "error": str(e)}

    async def set_storage(self, key: str, value: str, kind: str = "local") -> dict:
        """Storage mein value set karo — OpenClaw ke storageSetViaPlaywright() se inspired."""
        page = await self.engine.get_active_page()
        try:
            await page.evaluate(f"""({{ kind, key, value }}) => {{
                const store = kind === 'session' ? window.sessionStorage : window.localStorage;
                store.setItem(key, value);
            }}""", {"kind": kind, "key": key, "value": value})
            return {"ok": True, "action": "set_storage", "kind": kind, "key": key}
        except Exception as e:
            return {"ok": False, "error": str(e)}

    async def clear_storage(self, kind: str = "local") -> dict:
        """Storage clear karo — OpenClaw ke storageClearViaPlaywright() se inspired."""
        page = await self.engine.get_active_page()
        try:
            await page.evaluate(f"""({{ kind }}) => {{
                const store = kind === 'session' ? window.sessionStorage : window.localStorage;
                store.clear();
            }}""", {"kind": kind})
            return {"ok": True, "action": "clear_storage", "kind": kind}
        except Exception as e:
            return {"ok": False, "error": str(e)}

    # ════════════════════════════════════════════════════
    # 13. VIEWPORT / DEVICE EMULATION
    #     OpenClaw ke pw-tools-core.state.ts se
    # ════════════════════════════════════════════════════

    async def resize_viewport(self, width: int, height: int) -> dict:
        """Viewport size change karo — OpenClaw ke resizeViewportViaPlaywright() se inspired."""
        page = await self.engine.get_active_page()
        try:
            await page.set_viewport_size({"width": max(1, width), "height": max(1, height)})
            return {"ok": True, "width": width, "height": height}
        except Exception as e:
            return {"ok": False, "error": str(e)}

    async def emulate_device(self, device_name: str) -> dict:
        """
        Device emulate karo (iPhone, iPad etc.) — OpenClaw ke setDeviceViaPlaywright() se inspired.
        """
        from playwright.async_api import async_playwright

        try:
            p = await async_playwright().start()
            devices = p.devices
            if device_name not in devices:
                available = list(devices.keys())[:20]
                await p.stop()
                return {"ok": False, "error": f"Unknown device. Available: {available}"}
            device = devices[device_name]
            await p.stop()

            page = await self.engine.get_active_page()
            viewport = device.get("viewport", {})
            if viewport:
                await page.set_viewport_size(viewport)

            return {"ok": True, "device": device_name, "viewport": viewport}
        except Exception as e:
            return {"ok": False, "error": str(e)}

    async def emulate_color_scheme(self, scheme: str = "dark") -> dict:
        """Color scheme set karo (dark/light) — OpenClaw ke emulateMediaViaPlaywright() se inspired."""
        page = await self.engine.get_active_page()
        try:
            await page.emulate_media(color_scheme=scheme)
            return {"ok": True, "colorScheme": scheme}
        except Exception as e:
            return {"ok": False, "error": str(e)}

    async def set_offline(self, offline: bool = True) -> dict:
        """Offline mode toggle — OpenClaw ke setOfflineViaPlaywright() se inspired."""
        page = await self.engine.get_active_page()
        try:
            await page.context.set_offline(offline)
            return {"ok": True, "offline": offline}
        except Exception as e:
            return {"ok": False, "error": str(e)}

    async def set_extra_headers(self, headers: dict[str, str]) -> dict:
        """Custom HTTP headers set karo — OpenClaw ke setExtraHTTPHeadersViaPlaywright() se inspired."""
        page = await self.engine.get_active_page()
        try:
            await page.context.set_extra_http_headers(headers)
            return {"ok": True, "headers": list(headers.keys())}
        except Exception as e:
            return {"ok": False, "error": str(e)}

    async def set_http_credentials(
        self,
        username: Optional[str] = None,
        password: Optional[str] = None,
        clear: bool = False,
    ) -> dict:
        """HTTP credentials set karo — OpenClaw ke setHttpCredentialsViaPlaywright() se inspired."""
        page = await self.engine.get_active_page()
        try:
            if clear:
                await page.context.set_http_credentials(None)
                return {"ok": True, "action": "clear_credentials"}
            if not username:
                return {"ok": False, "error": "username is required (or set clear=True)"}
            await page.context.set_http_credentials({"username": username, "password": password or ""})
            return {"ok": True, "action": "set_credentials", "username": username}
        except Exception as e:
            return {"ok": False, "error": str(e)}

    async def set_geolocation(
        self,
        latitude: Optional[float] = None,
        longitude: Optional[float] = None,
        accuracy: float = 100,
        clear: bool = False,
    ) -> dict:
        """Geolocation set karo — OpenClaw ke setGeolocationViaPlaywright() se inspired."""
        page = await self.engine.get_active_page()
        try:
            if clear:
                await page.context.set_geolocation(None)
                await page.context.clear_permissions()
                return {"ok": True, "action": "clear_geolocation"}
            if latitude is None or longitude is None:
                return {"ok": False, "error": "latitude and longitude are required"}
            await page.context.set_geolocation({
                "latitude": latitude,
                "longitude": longitude,
                "accuracy": accuracy,
            })
            # Grant geolocation permission
            try:
                origin = page.url.split("/")[0] + "//" + page.url.split("/")[2]
                await page.context.grant_permissions(["geolocation"], origin=origin)
            except Exception:
                pass
            return {"ok": True, "latitude": latitude, "longitude": longitude}
        except Exception as e:
            return {"ok": False, "error": str(e)}

    # ════════════════════════════════════════════════════
    # 14. CONSOLE / ERRORS TOOLS
    # ════════════════════════════════════════════════════

    async def get_console_messages(self, level: Optional[str] = None) -> dict:
        """Console messages — OpenClaw ke browserConsoleMessages() se inspired."""
        messages = await self.engine.get_console_messages(level)
        return {"ok": True, "messages": messages, "count": len(messages)}

    async def get_page_errors(self) -> dict:
        """Page errors return karo."""
        errors = await self.engine.get_page_errors()
        return {"ok": True, "errors": errors, "count": len(errors)}

    # ════════════════════════════════════════════════════
    # 15. BROWSER LIFECYCLE TOOLS
    # ════════════════════════════════════════════════════

    async def browser_status(self) -> dict:
        """Browser status."""
        return await self.engine.status()

    async def browser_start(self) -> dict:
        """Browser start karo."""
        return await self.engine.launch()

    async def browser_stop(self) -> dict:
        """Browser stop karo."""
        return await self.engine.close()

    # ════════════════════════════════════════════════════
    # HELPER METHODS
    # ════════════════════════════════════════════════════

    def _resolve_locator(self, page, ref: Optional[str], selector: Optional[str]):
        """
        Ref ya selector se locator resolve karo.
        OpenClaw ke refLocator() se inspired.
        """
        if ref:
            # Normalize ref
            normalized = ref
            if normalized.startswith("@"):
                normalized = normalized[1:]
            elif normalized.startswith("ref="):
                normalized = normalized[4:]

            # Check if it's an eN ref from snapshot
            import re
            if re.match(r'^e\d+$', normalized):
                ref_data = self._last_snapshot_refs.get(normalized)
                if ref_data:
                    role = ref_data["role"]
                    name = ref_data.get("name")
                    nth = ref_data.get("nth")

                    if name:
                        locator = page.get_by_role(role, name=name, exact=True)
                    else:
                        locator = page.get_by_role(role)

                    if nth is not None and nth > 0:
                        locator = locator.nth(nth)

                    return locator
                else:
                    raise ValueError(
                        f'Unknown ref "{normalized}". Run a new snapshot and use a ref from that snapshot.'
                    )

            # Direct aria-ref
            return page.locator(f"aria-ref={normalized}")

        if selector:
            return page.locator(selector)

        raise ValueError("ref ya selector mein se ek dena zaroori hai.")

    def _friendly_error(self, error: Exception, target: Optional[str] = None) -> str:
        """
        Error message ko AI-friendly banao.
        OpenClaw ke toAIFriendlyError() se inspired.
        """
        msg = str(error)
        if "Timeout" in msg and target:
            return f'Element "{target}" not found or not interactable within timeout. Check if the ref is correct by running a new snapshot.'
        if "strict mode violation" in msg.lower():
            return f'Multiple elements match "{target}". Use a more specific ref or selector.'
        if target:
            return f'Action failed on "{target}": {msg}'
        return msg


# ─── Tool Definitions for AI Agent ───

def get_all_tool_definitions() -> list[dict]:
    """
    Saray tools ki definitions — Moonshot/OpenAI function calling format mein.
    Agent ke paas ye tools available honge.
    """
    return [
        # Navigation
        {
            "type": "function",
            "function": {
                "name": "navigate",
                "description": "Navigate to a URL in the browser. Automatically adds https:// if not provided.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "url": {"type": "string", "description": "The URL to navigate to"},
                        "timeout_ms": {"type": "integer", "description": "Timeout in milliseconds (default: 30000)", "default": 30000},
                    },
                    "required": ["url"],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "go_back",
                "description": "Go back in browser history (like pressing the Back button).",
                "parameters": {"type": "object", "properties": {}},
            },
        },
        {
            "type": "function",
            "function": {
                "name": "go_forward",
                "description": "Go forward in browser history.",
                "parameters": {"type": "object", "properties": {}},
            },
        },
        {
            "type": "function",
            "function": {
                "name": "reload",
                "description": "Reload the current page.",
                "parameters": {"type": "object", "properties": {}},
            },
        },
        # Interactions
        {
            "type": "function",
            "function": {
                "name": "click",
                "description": "Click on an element identified by ref (from snapshot, e.g. 'e5') or CSS selector.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "ref": {"type": "string", "description": "Element ref from snapshot (e.g. 'e5')"},
                        "selector": {"type": "string", "description": "CSS selector (alternative to ref)"},
                        "double_click": {"type": "boolean", "description": "Double click", "default": False},
                        "button": {"type": "string", "enum": ["left", "right", "middle"], "default": "left"},
                    },
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "type_text",
                "description": "Type text into an input field. Use ref from snapshot or selector. Set submit=true to press Enter after typing.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "text": {"type": "string", "description": "Text to type"},
                        "ref": {"type": "string", "description": "Element ref from snapshot"},
                        "selector": {"type": "string", "description": "CSS selector"},
                        "submit": {"type": "boolean", "description": "Press Enter after typing", "default": False},
                        "slowly": {"type": "boolean", "description": "Type with human-like delay", "default": False},
                    },
                    "required": ["text"],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "press_key",
                "description": "Press a keyboard key. Examples: Enter, Tab, Escape, ArrowDown, Control+a, Shift+Enter",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "key": {"type": "string", "description": "Key to press"},
                    },
                    "required": ["key"],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "hover",
                "description": "Hover over an element.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "ref": {"type": "string", "description": "Element ref from snapshot"},
                        "selector": {"type": "string", "description": "CSS selector"},
                    },
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "drag",
                "description": "Drag an element from start to end position.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "start_ref": {"type": "string", "description": "Start element ref"},
                        "end_ref": {"type": "string", "description": "End element ref"},
                        "start_selector": {"type": "string", "description": "Start CSS selector"},
                        "end_selector": {"type": "string", "description": "End CSS selector"},
                    },
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "select_option",
                "description": "Select option(s) from a dropdown/select element.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "values": {"type": "array", "items": {"type": "string"}, "description": "Values to select"},
                        "ref": {"type": "string", "description": "Element ref"},
                        "selector": {"type": "string", "description": "CSS selector"},
                    },
                    "required": ["values"],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "fill_form",
                "description": "Fill multiple form fields at once. Each field needs ref, value, and optional type (text/checkbox/radio).",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "fields": {
                            "type": "array",
                            "items": {
                                "type": "object",
                                "properties": {
                                    "ref": {"type": "string"},
                                    "value": {"type": "string"},
                                    "type": {"type": "string", "enum": ["text", "checkbox", "radio"], "default": "text"},
                                },
                                "required": ["ref", "value"],
                            },
                        },
                    },
                    "required": ["fields"],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "scroll_page",
                "description": "Scroll the page in a direction.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "direction": {"type": "string", "enum": ["up", "down", "left", "right", "top", "bottom"], "default": "down"},
                        "amount": {"type": "integer", "description": "Pixels to scroll (default 500)", "default": 500},
                    },
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "scroll_into_view",
                "description": "Scroll a specific element into view.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "ref": {"type": "string"},
                        "selector": {"type": "string"},
                    },
                },
            },
        },
        # Wait
        {
            "type": "function",
            "function": {
                "name": "wait_for",
                "description": "Wait for various conditions: specific time, text visible/hidden, selector, URL, load state, or JS function returning truthy.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "time_ms": {"type": "integer", "description": "Wait fixed milliseconds (max 30000)"},
                        "text": {"type": "string", "description": "Wait until text is visible"},
                        "text_gone": {"type": "string", "description": "Wait until text disappears"},
                        "selector": {"type": "string", "description": "Wait until selector is visible"},
                        "url": {"type": "string", "description": "Wait until URL matches"},
                        "load_state": {"type": "string", "enum": ["load", "domcontentloaded", "networkidle"]},
                        "timeout_ms": {"type": "integer", "default": 20000},
                    },
                },
            },
        },
        # Snapshot & Screenshot
        {
            "type": "function",
            "function": {
                "name": "snapshot",
                "description": "Take an ARIA snapshot of the page — shows all elements with refs (e1, e2...) for interaction. Always run this first to understand page structure before interacting.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "interactive_only": {"type": "boolean", "description": "Only show interactive elements (buttons, links, inputs)", "default": False},
                        "compact": {"type": "boolean", "description": "Remove empty structural elements", "default": True},
                        "selector": {"type": "string", "description": "Focus on a specific CSS selector"},
                    },
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "screenshot",
                "description": "Take a screenshot of the current page.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "full_page": {"type": "boolean", "description": "Capture full page (not just viewport)", "default": False},
                        "selector": {"type": "string", "description": "Capture specific element only"},
                    },
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "get_page_text",
                "description": "Get the text content of the current page (like reading it).",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "max_chars": {"type": "integer", "default": 50000},
                    },
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "query_selector",
                "description": "Find elements matching a CSS selector and get their details.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "selector": {"type": "string", "description": "CSS selector to query"},
                        "limit": {"type": "integer", "default": 20},
                    },
                    "required": ["selector"],
                },
            },
        },
        # Tab management
        {
            "type": "function",
            "function": {
                "name": "open_tab",
                "description": "Open a new browser tab, optionally with a URL.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "url": {"type": "string", "default": "about:blank"},
                    },
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "close_tab",
                "description": "Close a browser tab. Close current tab if no index specified.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "index": {"type": "integer", "description": "Tab index to close"},
                    },
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "list_tabs",
                "description": "List all open browser tabs with their URLs and titles.",
                "parameters": {"type": "object", "properties": {}},
            },
        },
        {
            "type": "function",
            "function": {
                "name": "focus_tab",
                "description": "Switch to a specific tab by index.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "index": {"type": "integer", "description": "Tab index to focus"},
                    },
                    "required": ["index"],
                },
            },
        },
        # JavaScript
        {
            "type": "function",
            "function": {
                "name": "evaluate_js",
                "description": "Execute JavaScript code in the browser page. Use for advanced operations not covered by other tools.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "js_code": {"type": "string", "description": "JavaScript code to execute (as a function expression)"},
                        "ref": {"type": "string", "description": "If provided, execute JS on this element"},
                    },
                    "required": ["js_code"],
                },
            },
        },
        # Downloads
        {
            "type": "function",
            "function": {
                "name": "download_by_click",
                "description": "Click an element to trigger a download and save the file.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "ref": {"type": "string"},
                        "selector": {"type": "string"},
                    },
                },
            },
        },
        # Upload
        {
            "type": "function",
            "function": {
                "name": "upload_files",
                "description": "Upload files to a file input element.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "file_paths": {"type": "array", "items": {"type": "string"}, "description": "Absolute file paths to upload"},
                        "ref": {"type": "string"},
                        "selector": {"type": "string"},
                    },
                    "required": ["file_paths"],
                },
            },
        },
        # Dialog
        {
            "type": "function",
            "function": {
                "name": "handle_dialog",
                "description": "Handle browser dialog (alert/confirm/prompt). Call BEFORE the action that triggers the dialog.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "accept": {"type": "boolean", "description": "Accept or dismiss the dialog", "default": True},
                        "prompt_text": {"type": "string", "description": "Text for prompt dialog"},
                    },
                },
            },
        },
        # PDF
        {
            "type": "function",
            "function": {
                "name": "save_as_pdf",
                "description": "Save the current page as a PDF file.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "path": {"type": "string", "description": "Custom save path (optional)"},
                    },
                },
            },
        },
        # Cookies & Storage
        {
            "type": "function",
            "function": {
                "name": "get_cookies",
                "description": "Get all browser cookies for the current context.",
                "parameters": {"type": "object", "properties": {}},
            },
        },
        {
            "type": "function",
            "function": {
                "name": "set_cookie",
                "description": "Set a browser cookie.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "cookie": {
                            "type": "object",
                            "properties": {
                                "name": {"type": "string"},
                                "value": {"type": "string"},
                                "url": {"type": "string"},
                                "domain": {"type": "string"},
                                "path": {"type": "string"},
                            },
                            "required": ["name", "value"],
                        },
                    },
                    "required": ["cookie"],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "get_storage",
                "description": "Get localStorage or sessionStorage data.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "kind": {"type": "string", "enum": ["local", "session"], "default": "local"},
                        "key": {"type": "string", "description": "Specific key to get (gets all if not provided)"},
                    },
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "set_storage",
                "description": "Set a value in localStorage or sessionStorage.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "key": {"type": "string"},
                        "value": {"type": "string"},
                        "kind": {"type": "string", "enum": ["local", "session"], "default": "local"},
                    },
                    "required": ["key", "value"],
                },
            },
        },
        # Viewport & Emulation
        {
            "type": "function",
            "function": {
                "name": "resize_viewport",
                "description": "Resize the browser viewport.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "width": {"type": "integer"},
                        "height": {"type": "integer"},
                    },
                    "required": ["width", "height"],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "emulate_color_scheme",
                "description": "Set color scheme to dark or light mode.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "scheme": {"type": "string", "enum": ["dark", "light", "no-preference"]},
                    },
                    "required": ["scheme"],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "set_offline",
                "description": "Toggle browser offline mode.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "offline": {"type": "boolean", "default": True},
                    },
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "set_extra_headers",
                "description": "Set custom HTTP headers for all requests.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "headers": {"type": "object", "description": "Header name-value pairs"},
                    },
                    "required": ["headers"],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "set_geolocation",
                "description": "Set browser geolocation. Use clear=true to reset.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "latitude": {"type": "number"},
                        "longitude": {"type": "number"},
                        "accuracy": {"type": "number", "default": 100},
                        "clear": {"type": "boolean", "default": False},
                    },
                },
            },
        },
        # Console
        {
            "type": "function",
            "function": {
                "name": "get_console_messages",
                "description": "Get browser console messages. Optionally filter by level (log, warning, error).",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "level": {"type": "string", "enum": ["log", "warning", "error", "info"]},
                    },
                },
            },
        },
    ]
