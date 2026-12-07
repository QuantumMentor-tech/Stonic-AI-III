---
name: craft-anything
description: Rebuild or study websites, apps, and games using craft-anything-cli in clean-room or gated deep mode.
author: Cortexa
version: 1.0.0
tags: [craft-anything, rebuild, clean-room, reverse-engineering, cli]
---

# Craft Anything (`craft-anything-cli`)

## Purpose
Use the local `craft-anything-cli` Rust engine to study targets via its ~320 inspection tools or run its Study → Build → Check → Ready rebuild workflow for websites, apps, or games.

## When to Use / When NOT to Use
- **Use when:** The user asks to recreate, rebuild, or port a website, app, or game, or wants to run `craft-anything-cli` inspection commands.
- **Do NOT use when:** The user only wants an explanation/audit of an existing codebase or Electron bundle (use `reverse-engineer-anything`).
- **Do NOT use:** The Craft Anything GUI desktop app. Use `craft-anything-cli` only.

## REA vs Craft Anything: Which to Use

| Goal | Use **reverse-engineer-anything (REA)** | Use **craft-anything** |
| --- | --- | --- |
| Explain how an existing app/bundle/binary works | Yes (primary) | Only as study input |
| Audit Electron/JS modules, imports & IPC boundaries | Yes (`analyze-javascript-application`) | No |
| Recreate or rebuild a website, app, or game | No | Yes (`rebuild`) |
| Needs a signed-in coding agent | No | Yes (for `rebuild`; `doctor`/`commands` do not) |

## Requirements Check
Resolve `craft-anything-cli` using `where.exe` or the Cortexa tools directory (`%LOCALAPPDATA%\Cortexa\tools\craft-anything\`):
```powershell
powershell -ExecutionPolicy Bypass -File "scripts/check-re-tools.ps1"
```
Direct CLI checks:
```powershell
$craft = (Get-ChildItem "$env:LOCALAPPDATA\Cortexa\tools\craft-anything" -Recurse -Filter "craft-anything-cli.exe" | Select-Object -First 1).FullName
& $craft --version
& $craft doctor
```

## Playbook
1. **Run `doctor` First (Mandatory Gate before `rebuild`):**
   - Execute `& $craft doctor`.
   - Check whether a supported coding agent is signed in on this PC.
   - **If NO coding agent is signed in:** Do NOT run `rebuild`. Switch to inspection-only mode (`& $craft commands`) and tell the user which coding agent sign-in is missing.
2. **Choose Clean-Room (Default) vs Deep Mode (`--deep`):**
   - **Default (`--clean-room`):** Reads nothing inside the original target. Use this by default.
   - **Deep Mode (`--deep`):** Reads code and files inside the target. You **MUST** call `ask_user` first to confirm:
     1. The user owns or is authorized to examine the target, and
     2. The user explicitly approves `--deep` mode.
   - If the user declines `--deep`, stay in `--clean-room` or abort cleanly.
3. **Run `rebuild` in Background (Never Block a Voice Turn):**
   - `rebuild` can run for several minutes. In voice mode, hand off through `parent_delegate_task`.
   - Inside the worker, start `rebuild` in the background with `Start-Process` and log redirection, then poll status with `os_process(action: "list")` and `fs_read` on the log:
     ```powershell
     $log = Join-Path $env:TEMP "craft-rebuild-$(Get-Date -Format 'yyyyMMdd_HHmmss').log"
     $err = "$log.err"
     $proc = Start-Process -FilePath $craft -ArgumentList @('rebuild', '<TARGET_OR_DASH>', '"<REQUEST>"', '--clean-room', '--rounds', '1') -RedirectStandardOutput $log -RedirectStandardError $err -PassThru -WindowStyle Hidden
     $proc.Id
     ```
   - Optional flags (only when requested): `--rounds N`, `--continue-in <folder>`, `--project-folder <folder>`, `--existing edit`.
   - Projects are saved under `Documents\Craft Anything\` (`craft.json`, `capture/`, `app/`, `checks/`, `investigation.cany/`).
4. **Generated Project Dependencies:**
   - When installing dependencies inside a generated project, prefer:
     ```powershell
     npm.cmd install --ignore-scripts
     ```
   - Ask the user before running any new kind of build/install command.

## Safety Rules
- **Never** copy third-party logos, photos, or copyrighted text unless the user explicitly confirms permission.
- **Never** run `--deep` without explicit `ask_user` confirmation of ownership/authorization.
- **Never** bypass DRM, logins, or anti-cheat.
- **Never** launch the Craft Anything GUI.
- **Never** touch `.env` or expose API keys.

## Output Format
1. **Doctor & Mode:** Coding agent status and whether `--clean-room` or `--deep` was used.
2. **Target & Project Path:** Target URL/path and output folder under `Documents\Craft Anything\`.
3. **Status / Result:** Study/build/check outcome, key files generated, and any remaining check warnings.

## Failure Handling
- **`craft-anything-cli.exe` not found:** Report the missing binary under `%LOCALAPPDATA%\Cortexa\tools\craft-anything\` and stop cleanly.
- **No coding agent signed in:** Report `doctor` output clearly, skip `rebuild`, and offer read-only inspection via `commands`.
- **User declines Deep mode:** Do not pass `--deep`; proceed only if clean-room is acceptable or stop with a clear message.
- **Process hung or cancelled:** Terminate the process tree using `taskkill /pid <PID> /T /F` via `os_exec` or `os_process(action: "kill", pid: <PID>)`.

## Handoff Summary to Parent Agent
Return a concise 3–5 sentence summary containing: `doctor` status, mode used (`--clean-room` or `--deep`), target, output folder path, and whether the rebuild/inspection succeeded or what is missing.
