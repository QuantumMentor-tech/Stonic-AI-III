"""
Agent Core — ReAct Loop + Moonshot/Kimi K2.5 API Integration.
Inspired by OpenClaw's pi-embedded-runner.ts, context.ts, tool-catalog.ts

Yeh agent browser tools ko Kimi K2.5 LLM ke saath combine karta hai
taake browser mein complex tasks autonomous complete ho sakein.
"""

import asyncio
import json
import time
from typing import Any, Optional

from openai import AsyncOpenAI

from browser_engine import BrowserEngine
from browser_tools import BrowserTools, get_all_tool_definitions
from pc_tools import Pctools, get_pc_tool_definitions
from security import detect_suspicious_patterns, is_dangerous_action


# ─── Constants ───

DEFAULT_MODEL = "kimi-k2.5"
MAX_ITERATIONS = 100  # Loop detection — max actions per task
MAX_CONTEXT_MESSAGES = 80  # Context window management

SYSTEM_PROMPT = """You are a powerful browser automation agent. You control a real Chromium browser and can interact with any website like a human.

## Your Capabilities
You have 30+ browser tools available including: navigate, click, type, press, hover, drag, select, fill forms, scroll, take snapshots, screenshots, manage tabs, execute JavaScript, download/upload files, handle dialogs, manage cookies/storage, emulate devices, and more.

## How to Work
1. **ALWAYS take a snapshot first** to understand the page structure before interacting
2. Use element refs from snapshots (e.g. 'e5', 'e12') to interact with elements
3. If a ref doesn't work, take a fresh snapshot — refs change when the page updates
4. Be patient — web pages take time to load, use wait_for when needed
5. For complex tasks, break them into small steps and verify each step

## Rules
- Always verify your actions by taking snapshots after important interactions
- If an action fails, try alternative approaches (different selector, wait and retry)
- Handle errors gracefully — pages may have popups, cookie banners, or CAPTCHAs
- For long tasks, keep working step by step without stopping
- Report your progress and findings clearly to the user
- When typing in search boxes, often you need to press Enter to submit

## Output Format
Think step by step about what to do, then call the appropriate tool. After the tool result, verify and continue.
"""


class BrowserAgent:
    """
    AI Browser Agent — Moonshot/Kimi K2.5 with browser tools.
    ReAct loop: Think → Act → Observe → Think → ...
    """

    def __init__(
        self,
        api_key: str,
        base_url: str = "https://api.moonshot.ai/v1",
        model: str = DEFAULT_MODEL,
        headless: bool = False,
        on_thinking: Optional[Any] = None,
        on_action: Optional[Any] = None,
        on_result: Optional[Any] = None,
        on_message: Optional[Any] = None,
    ):
        self.client = AsyncOpenAI(api_key=api_key, base_url=base_url)
        self.model = model
        self.engine = BrowserEngine(headless=headless)
        self.tools = BrowserTools(self.engine)
        self.pc_tools = Pctools()
        self.messages: list[dict] = []
        self.tool_definitions = get_all_tool_definitions() + get_pc_tool_definitions()
        self._iteration_count = 0
        self._is_running = False
        self._stop_requested = False

        # UI callbacks
        self._on_thinking = on_thinking
        self._on_action = on_action
        self._on_result = on_result
        self._on_message = on_message

        # Loop detection — OpenClaw ke tool-loop-detection.ts se inspired
        self._recent_actions: list[str] = []
        self._max_repeated_actions = 5

    async def initialize(self) -> dict:
        """Agent start karo — browser launch karo."""
        result = await self.engine.launch()
        self.messages = [{"role": "system", "content": SYSTEM_PROMPT}]
        return result

    async def run_task(self, user_task: str) -> str:
        """
        User task execute karo — ReAct loop.
        OpenClaw ke pi-embedded-runner.ts se inspired.
        """
        self._is_running = True
        self._stop_requested = False
        self._iteration_count = 0
        self._recent_actions = []

        # Add user message
        self.messages.append({"role": "user", "content": user_task})

        final_response = ""

        try:
            while self._iteration_count < MAX_ITERATIONS and not self._stop_requested:
                self._iteration_count += 1

                # Context compaction — OpenClaw ke compaction.ts se inspired
                self._compact_context()

                # Call LLM
                if self._on_thinking:
                    self._on_thinking(f"🧠 Thinking... (step {self._iteration_count})")

                try:
                    response = await self.client.chat.completions.create(
                        model=self.model,
                        messages=self.messages,
                        tools=self.tool_definitions,
                        tool_choice="auto",
                        temperature=1.0,
                        max_tokens=16384,
                    )
                except Exception as e:
                    error_msg = f"LLM API Error: {str(e)}"
                    if self._on_message:
                        self._on_message(f"❌ {error_msg}")
                    # Retry logic
                    if "rate_limit" in str(e).lower() or "429" in str(e):
                        if self._on_message:
                            self._on_message("⏳ Rate limited, 5 seconds wait...")
                        await asyncio.sleep(5)
                        continue
                    final_response = error_msg
                    break

                choice = response.choices[0]
                message = choice.message

                # Add assistant message to history
                self.messages.append(message.model_dump(exclude_none=True))

                # Check if agent wants to use tools
                if message.tool_calls:
                    for tool_call in message.tool_calls:
                        if self._stop_requested:
                            break

                        tool_name = tool_call.function.name
                        tool_args = {}
                        try:
                            tool_args = json.loads(tool_call.function.arguments or "{}")
                        except json.JSONDecodeError:
                            tool_args = {}

                        if self._on_action:
                            self._on_action(tool_name, tool_args)

                        # Loop detection
                        action_signature = f"{tool_name}:{json.dumps(tool_args, sort_keys=True)}"
                        if self._detect_loop(action_signature):
                            loop_msg = "⚠️ Repeated action detected. Taking a different approach..."
                            self.messages.append({
                                "role": "tool",
                                "tool_call_id": tool_call.id,
                                "content": json.dumps({
                                    "ok": False,
                                    "error": "You are repeating the same action. Try a different approach or take a new snapshot to see the current state."
                                }),
                            })
                            if self._on_message:
                                self._on_message(loop_msg)
                            continue

                        # Execute tool
                        tool_result = await self._execute_tool(tool_name, tool_args)

                        if self._on_result:
                            self._on_result(tool_name, tool_result)

                        # Add tool result to history
                        result_str = json.dumps(
                            tool_result, ensure_ascii=False, default=str
                        )

                        # Truncate very large results for context management
                        if len(result_str) > 15000:
                            result_str = result_str[:15000] + '\n..."TRUNCATED"'

                        self.messages.append({
                            "role": "tool",
                            "tool_call_id": tool_call.id,
                            "content": result_str,
                        })

                elif message.content:
                    # Agent gave a text response — task may be complete
                    final_response = message.content

                    # Print partial thinking before checking for stop
                    if self._on_message:
                        self._on_message(f"💬 {message.content}")

                    # Check if we need more thinking or if response is final
                    if choice.finish_reason == "stop":
                        break

                else:
                    # No content and no tools — something wrong
                    break

        except asyncio.CancelledError:
            final_response = "Task cancelled."
        except Exception as e:
            final_response = f"Error: {str(e)}"
        finally:
            self._is_running = False

        return final_response

    async def _execute_tool(self, name: str, args: dict) -> dict:
        """Tool execute karo by name."""
        try:
            # Check if it's a PC tool
            pc_tool_method = getattr(self.pc_tools, name, None)
            if pc_tool_method is not None:
                return await pc_tool_method(**args)

            # Check if it's a browser tool
            tool_method = getattr(self.tools, name, None)

            if tool_method is None:
                return {"ok": False, "error": f"Unknown tool: {name}"}

            # Special handling for certain tools
            if name == "get_page_text":
                return await self.tools.get_page_text_content(**args)
            if name == "get_page_html":
                return await self.tools.get_page_html_content(**args)

            result = await tool_method(**args)
            return result

        except Exception as e:
            return {"ok": False, "error": f"Tool execution error: {str(e)}"}

    def _detect_loop(self, action_signature: str) -> bool:
        """
        Same action baar baar repeat ho rahi hai to detect karo.
        OpenClaw ke tool-loop-detection.ts se inspired.
        """
        self._recent_actions.append(action_signature)
        if len(self._recent_actions) > 10:
            self._recent_actions = self._recent_actions[-10:]

        # Check for repetition
        if len(self._recent_actions) >= self._max_repeated_actions:
            last_n = self._recent_actions[-self._max_repeated_actions:]
            if len(set(last_n)) == 1:
                self._recent_actions = []  # Reset after detection
                return True
        return False

    def _compact_context(self):
        """
        Context too long ho to compact karo — puranay tool results summarize.
        OpenClaw ke compaction.ts se inspired.
        """
        if len(self.messages) <= MAX_CONTEXT_MESSAGES:
            return

        # Keep system prompt + last N messages
        keep_count = MAX_CONTEXT_MESSAGES // 2
        system_msgs = [m for m in self.messages if m.get("role") == "system"]
        recent = self.messages[-keep_count:]

        # Summarize what was removed
        removed_count = len(self.messages) - len(system_msgs) - keep_count
        if removed_count > 0:
            summary = {
                "role": "system",
                "content": f"[Context compacted: {removed_count} older messages removed to save context space. Recent conversation preserved.]",
            }
            self.messages = system_msgs + [summary] + recent

    async def stop(self):
        """Agent stop karo."""
        self._stop_requested = True

    async def shutdown(self):
        """Agent aur browser dono shutdown karo."""
        self._stop_requested = True
        await self.engine.close()

    @property
    def is_running(self) -> bool:
        return self._is_running
