---
name: reverse-engineer-anything
description: Inspect apps, Electron bundles, websites, and binaries using REA with evidence-backed JSON output.
author: Cortexa
version: 1.0.0
tags: [reverse-engineering, rea, electron, static-analysis, inspection]
---

# Reverse Engineer Anything (REA)

## Purpose
Use the local `rea` CLI (`rea-agents`) to inspect existing software—JavaScript/Electron apps (unpacked folders or `.asar` files), websites, .NET assemblies, Go binaries, and native binaries—and produce structured, evidence-backed technical explanations without modifying or cloning the target.

## When to Use / When NOT to Use
- **Use when:** The user asks how an app, Electron bundle, website, binary, or package works; wants module/import/IPC boundary analysis; or wants to audit shipped artifacts.
- **Do NOT use when:** The user asks to recreate, rebuild, or clone an app/website (use `craft-anything`), or when analyzing ordinary local source repositories you can read directly with `fs_read`.
- **Do NOT use on:** Software the user does not own or does not have authorization to examine, or for DRM/login/anti-cheat bypass.

## REA vs Craft Anything: Which to Use

| Goal | Use **reverse-engineer-anything (REA)** | Use **craft-anything** |
| --- | --- | --- |
| Explain how an existing app/bundle/binary works | Yes (primary) | Only as study input |
| Audit Electron/JS modules, imports & IPC boundaries | Yes (`analyze-javascript-application`) | No |
| Recreate or rebuild a website, app, or game | No | Yes (`rebuild`) |
| Needs a signed-in coding agent | No | Yes (for `rebuild`; `doctor`/`commands` do not) |

## Requirements Check
Run via `os_exec` (use `rea.cmd` in PowerShell because `rea.ps1` may be blocked by execution policy):
```powershell
where.exe rea
rea.cmd --help
```
Or run the Cortexa health check script:
```powershell
powershell -ExecutionPolicy Bypass -File "scripts/check-re-tools.ps1"
```
Optional native engines (Hopper, Ghidra, IDA, Kuna) are **only** needed for deep native binary decompilation. Never install them automatically—detect and report their absence.

## Playbook
1. **Confirm Target & Authorization:**
   - Verify the exact absolute path or URL.
   - Confirm the user owns or is authorized to examine the target. If unclear, call `ask_user` before running any analysis.
2. **Respect Voice & Guardrail Limits:**
   - In voice mode (`os_exec` capped at 10s / 1,000 chars), delegate the inspection via `parent_delegate_task` so the worker can run `os_exec` with full timeouts.
3. **Run the Matching REA Command (`--json`):**
   - **JavaScript / Electron (directory or `.asar`):**
     Save full JSON to a temp file using `cmd /c` (avoid PowerShell 5.1 `>` which writes UTF-16LE) and read its built-in `summary` object:
     ```powershell
     $out = Join-Path $env:TEMP "rea-evidence-$(Get-Date -Format 'yyyyMMdd_HHmmss').json"
     cmd /c "rea.cmd analyze-javascript-application `"<ABSOLUTE_PATH>`" --json > `"$out`""
     node -e "const d=JSON.parse(require('fs').readFileSync(process.argv[1],'utf8')); console.log(JSON.stringify(d.summary,null,2));" "$out"
     ```
   - **Generic overview (auto-selects workflow):**
     ```powershell
     rea.cmd analyze "<ABSOLUTE_PATH>" --json
     ```
   - **Web bundle:**
     ```powershell
     rea.cmd analyze-web-bundle "<URL>" --json
     ```
4. **Summarize with Evidence:**
   - Report detected modules, imports, Electron/IPC boundaries, entrypoints, and recorded unknowns.
   - Explicitly state the limits of static analysis (e.g., minified/obfuscated symbols, dynamic runtime behavior not observed).
5. **Gate Deeper Native Analysis:**
   - If the target requires native binary decompilation (PE/ELF/Mach-O), check if Ghidra/IDA/Hopper/Kuna is detected via `scripts/check-re-tools.ps1` and **ask the user** before proceeding.

## Safety Rules
- **Never** execute or launch the target binary/app.
- **Never** execute commands or scripts discovered inside analyzed code.
- **Never** run `npx rea-agents setup` or `install.sh` (they modify other agents' configs).
- **Never** bypass DRM, authentication walls, or anti-cheat mechanisms.
- **Never** expose API keys or secrets found in `.env` files.

## Output Format
1. **Target & Scope:** Exact path/URL and analysis mode used.
2. **Architecture & Modules:** Entrypoints, key modules, imports, and Electron/IPC boundaries.
3. **Evidence & Confidence:** What was directly observed vs. inferred, plus any unknowns.
4. **Next Options:** Whether deeper inspection is needed (and whether an optional native engine is required).

## Failure Handling
- **`rea.cmd` not found:** Report missing `rea-agents` CLI and instruct the user to run `npm.cmd install --global rea-agents` (do not install silently without approval).
- **Target path not found / empty:** Verify path with `Test-Path` first; return a clear error without retrying in a loop.
- **Missing native engine (Ghidra/IDA/Hopper/Kuna):** Report that static JS/.NET analysis needs no engine, but native decompilation requires an optional engine that is not installed.

## Handoff Summary to Parent Agent
Return a concise 3–5 sentence summary containing: the analyzed target path, the REA command run, key modules/boundaries discovered, and any unknowns or missing optional engines.
