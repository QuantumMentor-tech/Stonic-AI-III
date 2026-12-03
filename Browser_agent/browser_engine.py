"""
Browser Engine — Chromium launch, manage, CDP connection.
Inspired by OpenClaw's pw-session.ts, chrome.ts, cdp.ts
"""

import asyncio
import base64
import os
import signal
import sys
from pathlib import Path
from typing import Optional

from playwright.async_api import (
    async_playwright,
    Browser,
    BrowserContext,
    Page,
    Playwright,
    TimeoutError as PlaywrightTimeout,
)


class BrowserEngine:
    """
    Chromium browser ka complete lifecycle manage karta hai.
    OpenClaw ke chrome.ts + pw-session.ts se inspired.
    """

    def __init__(self, headless: bool = False, user_data_dir: Optional[str] = None):
        self._headless = headless
        self._user_data_dir = user_data_dir or str(
            Path.home() / ".browser_agent" / "chromium_profile"
        )
        self._playwright: Optional[Playwright] = None
        self._browser: Optional[Browser] = None
        self._context: Optional[BrowserContext] = None
        self._pages: dict[str, Page] = {}  # target_id -> Page
        self._active_page: Optional[Page] = None
        self._console_messages: list[dict] = []
        self._page_errors: list[dict] = []
        self._downloads_dir = str(Path.home() / ".browser_agent" / "downloads")
        self._screenshots_dir = str(Path.home() / ".browser_agent" / "screenshots")

        # Create directories
        os.makedirs(self._user_data_dir, exist_ok=True)
        os.makedirs(self._downloads_dir, exist_ok=True)
        os.makedirs(self._screenshots_dir, exist_ok=True)

    async def launch(self) -> dict:
        """
        Chromium browser launch karo with CDP support.
        OpenClaw ke launchOpenClawChrome() se inspired.
        Returns browser status.
        """
        if self._browser and self._browser.is_connected():
            return await self.status()

        self._playwright = await async_playwright().start()

        launch_args = [
            "--no-first-run",
            "--no-default-browser-check",
            "--disable-sync",
            "--disable-background-networking",
            "--disable-component-update",
            "--disable-features=Translate,MediaRouter",
            "--disable-session-crashed-bubble",
            "--hide-crash-restore-bubble",
            "--password-store=basic",
            "--disable-blink-features=AutomationControlled",
        ]

        if sys.platform == "linux":
            launch_args.append("--disable-dev-shm-usage")

        self._browser = await self._playwright.chromium.launch(
            headless=self._headless,
            args=launch_args,
        )

        # Create context with viewport, downloads, and realistic User-Agent
        self._context = await self._browser.new_context(
            viewport={"width": 1280, "height": 900},
            user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
            accept_downloads=True,
            ignore_https_errors=True,
        )
        
        # Inject stealth scripts to all pages in this context
        await self._context.add_init_script("""
            Object.defineProperty(navigator, 'webdriver', {
                get: () => undefined
            });
        """)

        # Open initial page
        page = await self._context.new_page()
        self._active_page = page
        self._setup_page_listeners(page)

        return await self.status()

    def _setup_page_listeners(self, page: Page):
        """
        Page ke events listen karo — console, errors, requests.
        OpenClaw ke ensurePageState() se inspired.
        """
        page.on("console", lambda msg: self._console_messages.append({
            "type": msg.type,
            "text": msg.text,
            "timestamp": _now_iso(),
        }))
        page.on("pageerror", lambda err: self._page_errors.append({
            "message": str(err),
            "timestamp": _now_iso(),
        }))
        page.on("close", lambda _: None)

        # Limit stored messages
        if len(self._console_messages) > 500:
            self._console_messages = self._console_messages[-500:]
        if len(self._page_errors) > 200:
            self._page_errors = self._page_errors[-200:]

    async def status(self) -> dict:
        """Browser status return karo."""
        if not self._browser or not self._browser.is_connected():
            return {"running": False}

        pages_info = []
        if self._context:
            for p in self._context.pages:
                pages_info.append({
                    "url": p.url,
                    "title": await p.title(),
                })

        return {
            "running": True,
            "headless": self._headless,
            "pages": pages_info,
            "activePage": self._active_page.url if self._active_page else None,
        }

    async def get_active_page(self) -> Page:
        """Active page return karo, nahi hai to error."""
        if not self._active_page or self._active_page.is_closed():
            if self._context and self._context.pages:
                self._active_page = self._context.pages[-1]
            else:
                raise RuntimeError("No active page. Browser start karo pehle.")
        return self._active_page

    async def navigate(self, url: str, timeout_ms: int = 30000) -> dict:
        """
        URL par navigate karo.
        OpenClaw ke navigateViaPlaywright() se inspired.
        """
        page = await self.get_active_page()

        # URL validation
        if not url.startswith(("http://", "https://", "file://", "about:")):
            url = "https://" + url

        try:
            response = await page.goto(url, timeout=timeout_ms, wait_until="domcontentloaded")
            return {
                "ok": True,
                "url": page.url,
                "title": await page.title(),
                "status": response.status if response else None,
            }
        except PlaywrightTimeout:
            return {
                "ok": False,
                "url": page.url,
                "error": f"Navigation timeout ({timeout_ms}ms) for {url}",
            }
        except Exception as e:
            return {"ok": False, "url": url, "error": str(e)}

    async def open_tab(self, url: str = "about:blank") -> dict:
        """
        New tab open karo.
        OpenClaw ke createPageViaPlaywright() se inspired.
        """
        if not self._context:
            raise RuntimeError("Browser not started.")

        page = await self._context.new_page()
        self._setup_page_listeners(page)
        self._active_page = page

        if url and url != "about:blank":
            await self.navigate(url)

        return {
            "ok": True,
            "url": page.url,
            "title": await page.title(),
            "tabCount": len(self._context.pages),
        }

    async def close_tab(self, index: Optional[int] = None) -> dict:
        """Tab close karo — index se ya active tab."""
        if not self._context:
            raise RuntimeError("Browser not started.")

        pages = self._context.pages
        if not pages:
            return {"ok": False, "error": "No pages to close."}

        if index is not None:
            if 0 <= index < len(pages):
                target = pages[index]
            else:
                return {"ok": False, "error": f"Invalid tab index: {index}"}
        else:
            target = self._active_page or pages[-1]

        await target.close()

        # Update active page
        remaining = self._context.pages
        if remaining:
            self._active_page = remaining[-1]
        else:
            self._active_page = None

        return {"ok": True, "remainingTabs": len(remaining)}

    async def list_tabs(self) -> list[dict]:
        """
        Saray open tabs list karo.
        OpenClaw ke listPagesViaPlaywright() se inspired.
        """
        if not self._context:
            return []

        tabs = []
        for i, page in enumerate(self._context.pages):
            tabs.append({
                "index": i,
                "url": page.url,
                "title": await page.title(),
                "active": page == self._active_page,
            })
        return tabs

    async def focus_tab(self, index: int) -> dict:
        """Tab ko focus karo by index."""
        if not self._context:
            raise RuntimeError("Browser not started.")

        pages = self._context.pages
        if 0 <= index < len(pages):
            self._active_page = pages[index]
            await self._active_page.bring_to_front()
            return {"ok": True, "url": self._active_page.url}
        else:
            return {"ok": False, "error": f"Invalid tab index: {index}"}

    async def take_screenshot(
        self,
        full_page: bool = False,
        selector: Optional[str] = None,
        img_type: str = "png",
    ) -> dict:
        """
        Screenshot capture karo.
        OpenClaw ke takeScreenshotViaPlaywright() se inspired.
        """
        page = await self.get_active_page()

        try:
            if selector:
                element = page.locator(selector).first
                buffer = await element.screenshot(type=img_type)
            else:
                buffer = await page.screenshot(type=img_type, full_page=full_page)

            # Save to file
            import time
            filename = f"screenshot_{int(time.time())}.{img_type}"
            filepath = os.path.join(self._screenshots_dir, filename)
            with open(filepath, "wb") as f:
                f.write(buffer)

            b64 = base64.b64encode(buffer).decode("utf-8")

            return {
                "ok": True,
                "path": filepath,
                "base64": b64[:200] + "..." if len(b64) > 200 else b64,
                "size": len(buffer),
                "url": page.url,
            }
        except Exception as e:
            return {"ok": False, "error": str(e)}

    async def get_console_messages(self, level: Optional[str] = None) -> list[dict]:
        """Console messages return karo, optional level filter."""
        if level:
            return [m for m in self._console_messages if m["type"] == level]
        return self._console_messages[-50:]  # Last 50

    async def get_page_errors(self) -> list[dict]:
        """Page errors return karo."""
        return self._page_errors[-20:]

    async def close(self) -> dict:
        """
        Browser gracefully close karo.
        OpenClaw ke stopOpenClawChrome() se inspired.
        """
        try:
            if self._context:
                await self._context.close()
            if self._browser:
                await self._browser.close()
            if self._playwright:
                await self._playwright.stop()
        except Exception:
            pass
        finally:
            self._browser = None
            self._context = None
            self._active_page = None
            self._playwright = None

        return {"ok": True, "message": "Browser closed."}

    @property
    def is_running(self) -> bool:
        return self._browser is not None and self._browser.is_connected()


def _now_iso() -> str:
    from datetime import datetime, timezone
    return datetime.now(timezone.utc).isoformat()
