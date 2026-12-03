"""
PC Automation Tools — OpenClaw-inspired OS control.

Agent ke paas browser ke ilawa PC (Operating System) control karne ki power hogi.
File system operations, terminal commands, aur PyAutoGUI ke zariye mouse/keyboard control.
"""

import os
import subprocess
import traceback
from typing import Optional

try:
    import pyautogui
    # PyAutoGUI fail-safe settings
    pyautogui.FAILSAFE = True
    pyautogui.PAUSE = 0.5
except ImportError:
    pyautogui = None


class Pctools:
    """PC/OS level automation tools."""

    def __init__(self):
        self.cwd = os.getcwd()

    # ════════════════════════════════════════════════════
    # 1. TERMINAL / COMMAND EXECUTION
    # ════════════════════════════════════════════════════

    async def run_terminal_command(
        self,
        command: str,
        timeout_sec: int = 30,
        cwd: Optional[str] = None,
    ) -> dict:
        """
        Terminal/CMD mein command run karo.
        """
        exec_dir = cwd or self.cwd
        try:
            # shell=True to allow complex bash/cmd commands
            # capture_output to get stdout/stderr
            process = subprocess.run(
                command,
                shell=True,
                cwd=exec_dir,
                capture_output=True,
                text=True,
                timeout=timeout_sec,
            )
            
            return {
                "ok": process.returncode == 0,
                "action": "run_command",
                "command": command,
                "stdout": process.stdout[:50000],  # Truncate if too long
                "stderr": process.stderr[:10000],
                "exit_code": process.returncode,
            }
        except subprocess.TimeoutExpired:
            return {
                "ok": False,
                "error": f"Command '{command}' timed out after {timeout_sec} seconds."
            }
        except Exception as e:
            return {"ok": False, "error": str(e)}

    # ════════════════════════════════════════════════════
    # 2. FILE SYSTEM OPERATIONS
    # ════════════════════════════════════════════════════

    async def read_file(self, path: str) -> dict:
        """File read karo."""
        try:
            full_path = os.path.abspath(os.path.join(self.cwd, path))
            if not os.path.exists(full_path):
                return {"ok": False, "error": f"File not found: {full_path}"}
            
            with open(full_path, "r", encoding="utf-8") as f:
                content = f.read()
            
            return {
                "ok": True,
                "action": "read_file",
                "path": full_path,
                "content": content[:50000], # max 50k chars
                "size_bytes": len(content)
            }
        except Exception as e:
            return {"ok": False, "error": str(e)}

    async def write_file(self, path: str, content: str, mode: str = "w") -> dict:
        """
        File write karo (overwrite ya append).
        mode: 'w' for overwrite, 'a' for append
        """
        try:
            full_path = os.path.abspath(os.path.join(self.cwd, path))
            os.makedirs(os.path.dirname(full_path), exist_ok=True)
            
            with open(full_path, mode, encoding="utf-8") as f:
                f.write(content)
                
            return {
                "ok": True,
                "action": "write_file",
                "path": full_path,
                "mode": mode,
                "bytes_written": len(content)
            }
        except Exception as e:
            return {"ok": False, "error": str(e)}

    async def list_directory(self, path: str = ".") -> dict:
        """Folder ke files aur folders list karo."""
        try:
            full_path = os.path.abspath(os.path.join(self.cwd, path))
            if not os.path.isdir(full_path):
                return {"ok": False, "error": f"Directory not found: {full_path}"}
            
            items = []
            for item in os.listdir(full_path):
                item_path = os.path.join(full_path, item)
                is_dir = os.path.isdir(item_path)
                size = os.path.getsize(item_path) if not is_dir else 0
                items.append({
                    "name": item,
                    "type": "directory" if is_dir else "file",
                    "size": size
                })
                
            return {
                "ok": True,
                "action": "list_directory",
                "path": full_path,
                "items": items[:100], # return up to 100 items
                "total_items": len(items)
            }
        except Exception as e:
            return {"ok": False, "error": str(e)}

    # ════════════════════════════════════════════════════
    # 3. PYAUTOGUI CONTROL (Native OS Mouse & Keyboard)
    # ════════════════════════════════════════════════════

    async def pyautogui_control(
        self,
        command: str,
        x: Optional[int] = None,
        y: Optional[int] = None,
        button: str = "left",
        clicks: int = 1,
        text: Optional[str] = None,
        keys: Optional[list[str]] = None,
    ) -> dict:
        """
        PyAutoGUI commands execute karo.
        command: move, click, drag, type, press, hotkey, scroll
        """
        if pyautogui is None:
            return {"ok": False, "error": "pyautogui is not installed. Run 'pip install pyautogui'"}

        try:
            # Current mouse position before action
            start_x, start_y = pyautogui.position()
            
            if command == "move":
                if x is None or y is None:
                    return {"ok": False, "error": "x and y coordinates required for move"}
                pyautogui.moveTo(x, y, duration=0.5)
                
            elif command == "click":
                if x is not None and y is not None:
                    pyautogui.click(x=x, y=y, clicks=clicks, button=button)
                else:
                    pyautogui.click(clicks=clicks, button=button)
                    
            elif command == "drag":
                if x is None or y is None:
                    return {"ok": False, "error": "x and y coordinates required for drag"}
                pyautogui.dragTo(x, y, duration=0.5, button=button)
                
            elif command == "type":
                if not text:
                    return {"ok": False, "error": "text required for type command"}
                pyautogui.write(text, interval=0.05)
                
            elif command == "press":
                if not keys:
                    return {"ok": False, "error": "keys list required for press command (e.g. ['enter'])"}
                for key in keys:
                    pyautogui.press(key)
                    
            elif command == "hotkey":
                if not keys:
                    return {"ok": False, "error": "keys required for hotkey (e.g. ['ctrl', 'c'])"}
                pyautogui.hotkey(*keys)
                
            elif command == "scroll":
                if y is None:
                    return {"ok": False, "error": "y required for scroll amount (+up, -down)"}
                pyautogui.scroll(y)
                
            else:
                return {"ok": False, "error": f"Unknown pyautogui command: {command}"}
                
            end_x, end_y = pyautogui.position()
            
            return {
                "ok": True,
                "action": f"pyautogui_{command}",
                "mouse_pos": {"x": end_x, "y": end_y}
            }
            
        except pyautogui.FailSafeException:
            return {"ok": False, "error": "PyAutoGUI FailSafe triggered! Mouse moved to screen corner (abort)."}
        except Exception as e:
            return {"ok": False, "error": f"PyAutoGUI error: {str(e)}"}


# ─── Tool Definitions for AI Agent ───

def get_pc_tool_definitions() -> list[dict]:
    """PC automation tools for Moonshot Kimi."""
    return [
        {
            "type": "function",
            "function": {
                "name": "run_terminal_command",
                "description": "Execute a terminal / CMD command on the underlying OS. Use only when asked to interact with the OS or PC.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "command": {"type": "string", "description": "The bash/cmd command to execute"},
                        "timeout_sec": {"type": "integer", "description": "Timeout in seconds", "default": 30},
                        "cwd": {"type": "string", "description": "Optional working directory path"}
                    },
                    "required": ["command"]
                }
            }
        },
        {
            "type": "function",
            "function": {
                "name": "read_file",
                "description": "Read the contents of a file from the OS filesystem.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "path": {"type": "string", "description": "Absolute or relative path to the file"}
                    },
                    "required": ["path"]
                }
            }
        },
        {
            "type": "function",
            "function": {
                "name": "write_file",
                "description": "Write or append content to a file on the OS filesystem.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "path": {"type": "string", "description": "Path to the file"},
                        "content": {"type": "string", "description": "Content to write"},
                        "mode": {"type": "string", "enum": ["w", "a"], "description": "w for overwrite, a for append", "default": "w"}
                    },
                    "required": ["path", "content"]
                }
            }
        },
        {
            "type": "function",
            "function": {
                "name": "list_directory",
                "description": "List all files and folders in a specific directory on the OS.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "path": {"type": "string", "description": "Path to the directory (default: current directory)", "default": "."}
                    }
                }
            }
        },
        {
            "type": "function",
            "function": {
                "name": "pyautogui_control",
                "description": "Control native OS mouse and keyboard globally (outside browser) using PyAutoGUI. Useful for native PC applications.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "command": {
                            "type": "string", 
                            "enum": ["move", "click", "drag", "type", "press", "hotkey", "scroll"],
                            "description": "The action to perform"
                        },
                        "x": {"type": "integer", "description": "Screen X coordinate (for move, click, drag)"},
                        "y": {"type": "integer", "description": "Screen Y coordinate (for move, click, drag) or scroll amount (+up, -down)"},
                        "button": {"type": "string", "enum": ["left", "right", "middle"], "default": "left"},
                        "clicks": {"type": "integer", "default": 1},
                        "text": {"type": "string", "description": "Text to type (for 'type' command)"},
                        "keys": {
                            "type": "array", 
                            "items": {"type": "string"},
                            "description": "Array of keys for 'press' or 'hotkey' (e.g. ['ctrl', 'c'])"
                        }
                    },
                    "required": ["command"]
                }
            }
        }
    ]
