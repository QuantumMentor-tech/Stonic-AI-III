"""
Browser Agent CLI — Terminal interface for the AI Browser Agent.
Rich library use karta hai beautiful output ke liye.
"""

import asyncio
import json
import os
import sys

from dotenv import load_dotenv
from rich.console import Console
from rich.live import Live
from rich.markdown import Markdown
from rich.panel import Panel
from rich.spinner import Spinner
from rich.table import Table
from rich.text import Text

from agent import BrowserAgent

# Load .env
load_dotenv()

console = Console()


def print_banner():
    """Startup banner print karo."""
    banner = """
╔══════════════════════════════════════════════════════════╗
║           🌐 AI Browser Agent — v1.0                    ║
║        Powered by Moonshot Kimi K2.5 + Playwright       ║
║     100% OpenClaw-Inspired Browser Automation Tools      ║
╚══════════════════════════════════════════════════════════╝
"""
    console.print(banner, style="bold cyan")

    info_table = Table(show_header=False, box=None, padding=(0, 2))
    info_table.add_column("Key", style="bold yellow")
    info_table.add_column("Value", style="white")
    info_table.add_row("🔧 Tools", "35+ Browser & PC Automation tools")
    info_table.add_row("🤖 Model", "Kimi K2.5 (Moonshot AI)")
    info_table.add_row("🔄 Engine", "Playwright + Chromium")
    info_table.add_row("📝 Commands", "Type your task or /help for commands")
    console.print(info_table)
    console.print()


def print_help():
    """Help commands show karo."""
    help_table = Table(title="📚 Commands", show_header=True, header_style="bold magenta")
    help_table.add_column("Command", style="cyan")
    help_table.add_column("Description", style="white")
    help_table.add_row("/help", "Show this help message")
    help_table.add_row("/status", "Browser status check")
    help_table.add_row("/tabs", "List all open tabs")
    help_table.add_row("/screenshot", "Take screenshot of current page")
    help_table.add_row("/stop", "Stop current task")
    help_table.add_row("/quit or /exit", "Exit the agent")
    help_table.add_row("/headless", "Toggle headless mode (restart required)")
    help_table.add_row("/clear", "Clear conversation history")
    console.print(help_table)
    console.print()


class AgentUI:
    """Terminal UI for the browser agent."""

    def __init__(self):
        self.agent: BrowserAgent | None = None
        self._current_task: asyncio.Task | None = None

    def on_thinking(self, msg: str):
        """Agent thinking callback."""
        console.print(f"  {msg}", style="dim italic")

    def on_action(self, tool_name: str, tool_args: dict):
        """Tool action callback."""
        args_str = json.dumps(tool_args, ensure_ascii=False, default=str)
        if len(args_str) > 200:
            args_str = args_str[:200] + "..."
        console.print(f"  ⚡ [bold yellow]{tool_name}[/bold yellow]({args_str})")

    def on_result(self, tool_name: str, result: dict):
        """Tool result callback."""
        ok = result.get("ok", True)
        status = "✅" if ok else "❌"
        summary = self._summarize_result(tool_name, result)
        console.print(f"  {status} {summary}", style="green" if ok else "red")

    def on_message(self, msg: str):
        """Agent message callback."""
        if msg.startswith("💬 "):
            content = msg[2:].strip()
            console.print()
            console.print(Panel(
                Markdown(content),
                title="🤖 Agent Response",
                border_style="bright_blue",
                padding=(1, 2),
            ))
        else:
            console.print(f"  {msg}")

    def _summarize_result(self, tool_name: str, result: dict) -> str:
        """Result ka short summary banao."""
        if tool_name == "navigate":
            return f"Navigated to: {result.get('url', '?')}"
        if tool_name == "click":
            return f"Clicked: {result.get('target', '?')}"
        if tool_name == "type_text":
            return f"Typed: \"{result.get('text', '?')}\""
        if tool_name == "snapshot":
            refs = result.get("stats", {}).get("refs", 0)
            interacts = result.get("stats", {}).get("interactive", 0)
            return f"Snapshot: {refs} refs ({interacts} interactive)"
        if tool_name == "screenshot":
            return f"Screenshot saved: {result.get('path', '?')}"
        if tool_name == "press_key":
            return f"Pressed: {result.get('key', '?')}"
        if tool_name in ("list_tabs", "get_cookies"):
            return f"Count: {result.get('count', 0)}"
        if tool_name == "wait_for":
            return "Wait completed"
        if tool_name == "evaluate_js":
            r = result.get("result", "")
            return f"JS result: {str(r)[:100]}"
        if tool_name == "scroll_page":
            return f"Scrolled {result.get('direction', 'down')}"
        if "error" in result:
            return f"Error: {result['error'][:100]}"
        return f"{tool_name} completed"

    async def initialize(self):
        """Agent initialize karo."""
        api_key = os.getenv("MOONSHOT_API_KEY")
        if not api_key:
            console.print("❌ [bold red]MOONSHOT_API_KEY not found in .env![/bold red]")
            console.print("   .env file mein MOONSHOT_API_KEY=your_key set karo.")
            sys.exit(1)

        console.print("🚀 [bold]Browser launch ho raha hai...[/bold]")

        self.agent = BrowserAgent(
            api_key=api_key,
            headless=False,
            on_thinking=self.on_thinking,
            on_action=self.on_action,
            on_result=self.on_result,
            on_message=self.on_message,
        )

        result = await self.agent.initialize()
        console.print("✅ [bold green]Browser ready![/bold green]")
        console.print()

    async def handle_command(self, command: str) -> bool:
        """
        Slash command handle karo.
        Returns True if should continue, False if should exit.
        """
        cmd = command.strip().lower()

        if cmd in ("/quit", "/exit"):
            console.print("👋 Shutting down...")
            if self.agent:
                await self.agent.shutdown()
            return False

        if cmd == "/help":
            print_help()
            return True

        if cmd == "/status":
            if self.agent:
                status = await self.agent.engine.status()
                console.print(Panel(
                    json.dumps(status, indent=2, ensure_ascii=False),
                    title="📊 Browser Status",
                    border_style="cyan",
                ))
            return True

        if cmd == "/tabs":
            if self.agent:
                tabs = await self.agent.engine.list_tabs()
                tab_table = Table(title="📑 Open Tabs")
                tab_table.add_column("#", style="cyan")
                tab_table.add_column("URL", style="white")
                tab_table.add_column("Title", style="green")
                tab_table.add_column("Active", style="yellow")
                for tab in tabs:
                    tab_table.add_row(
                        str(tab["index"]),
                        tab["url"][:60],
                        tab["title"][:40],
                        "★" if tab["active"] else "",
                    )
                console.print(tab_table)
            return True

        if cmd == "/screenshot":
            if self.agent:
                result = await self.agent.tools.screenshot()
                if result.get("ok"):
                    console.print(f"📸 Screenshot saved: [bold]{result['path']}[/bold]")
                else:
                    console.print(f"❌ {result.get('error')}")
            return True

        if cmd == "/stop":
            if self.agent and self.agent.is_running:
                await self.agent.stop()
                console.print("⏹️ Task stop request sent.")
            else:
                console.print("No running task.")
            return True

        if cmd == "/clear":
            if self.agent:
                self.agent.messages = [self.agent.messages[0]]  # Keep system prompt
                console.print("🔄 Conversation history cleared.")
            return True

        console.print(f"Unknown command: {command}. Type /help for commands.")
        return True

    async def run(self):
        """Main loop."""
        print_banner()
        await self.initialize()

        while True:
            try:
                console.print("─" * 50, style="dim")
                user_input = console.input("[bold cyan]🧑 You > [/bold cyan]").strip()

                if not user_input:
                    continue

                if user_input.startswith("/"):
                    should_continue = await self.handle_command(user_input)
                    if not should_continue:
                        break
                    continue

                # Run task
                console.print()
                console.print(f"📋 [bold]Task:[/bold] {user_input}")
                console.print("⏳ [dim]Working on it...[/dim]")
                console.print()

                try:
                    response = await self.agent.run_task(user_input)
                    if response and not response.startswith("💬"):
                        console.print()
                        console.print(Panel(
                            Markdown(response),
                            title="🤖 Final Response",
                            border_style="bright_green",
                            padding=(1, 2),
                        ))
                except KeyboardInterrupt:
                    console.print("\n⏹️ Task interrupted by user.")
                    if self.agent:
                        await self.agent.stop()
                except Exception as e:
                    console.print(f"\n❌ Error: {str(e)}", style="red")

                console.print()

            except KeyboardInterrupt:
                console.print("\n👋 Exiting...")
                break
            except EOFError:
                break

        # Cleanup
        if self.agent:
            await self.agent.shutdown()
        console.print("✅ [bold]Browser Agent closed. Goodbye! 👋[/bold]")


def main():
    """Entry point."""
    try:
        asyncio.run(AgentUI().run())
    except KeyboardInterrupt:
        console.print("\n👋 Bye!")


if __name__ == "__main__":
    main()
