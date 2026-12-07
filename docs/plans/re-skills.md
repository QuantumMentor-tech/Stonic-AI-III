# Plan: REA & Craft Anything CLI Integration as Cortexa Skills

> **Date:** 2026-12-07  
> **Project:** Cortexa (`cortexa`, `v1.0.17` — rebrand already applied in `package.json` and `electron-builder.yml`)  
> **Host:** Windows (`Node v26.12.1`, `npm.cmd 11.20.0`)

---

## 1. Phase 0 Recon Findings

### Codebase & Packaging
1. **Skill Loading (`electron/main/ipc/skills-handlers.js`):**
   - Reads YAML frontmatter (`name`, `description`, `author`, `version`, `tags`) and `body` from `SKILL.md`.
   - Core skills path: `electron/skills/core/<folder>/SKILL.md` in dev; `path.join(process.resourcesPath, 'skills', 'core')` when packaged.
   - **Gap found:** `electron-builder.yml` `extraResources` does not currently copy `electron/skills/core` to `skills/core`. We will add that mapping.
   - **Gap found:** `skills-load-content` does not check `skillMeta.enabled`, so a disabled skill could still be loaded by `load_skill`. We will enforce `if (!skillMeta.enabled) return { error: ... }` in `skills-load-content` so toggled-off skills cannot be loaded.
2. **Runtime & Guardrails (`runtime-tools.ts`, `runtime-executor.ts`, `guardrails.ts`):**
   - `os_exec` runs PowerShell commands on Windows (`timeout` 5–300s, default 30s; clamped to **10,000 ms** and **1,000 output chars** in direct/unified voice mode, or **200,000 chars** in worker/delegation mode).
   - `os_process` supports `list` and `kill` by PID.
   - Long-running `craft-anything-cli rebuild` jobs must run via `parent_delegate_task` and launch in the background (`Start-Process` with stdout/stderr redirected to a log file), then be polled via `os_process` / `fs_read`.
3. **Worker Skill Discovery (`executeDelegation.ts`, `voice-assistant-prompts.ts`, `useTextAgent.ts`):**
   - `useTextAgent.ts` injects enabled skills from `skills-get-all`. `voice-assistant-prompts.ts` instructs the voice agent to call `load_skill(skill_name)` before delegating, and `SHARED_WORKER_AI_TOOLS` includes `load_skill`.

### Official Sources & Versions
- **REA (`morluto/rea`, npm `rea-agents`):**
  - Latest npm version: **`7.0.0`** (Node `>=22.19.0` satisfied by `v26.12.1`).
  - Install command: `npm.cmd install --global rea-agents` (never run `npx rea-agents setup` or `install.sh`).
  - Verified CLI commands (`docs/getting-started/cli.md`):
    - `rea --help`
    - `rea analyze-javascript-application <absolute-path> --json` (static JS/Electron analysis; save large JSON to a file and project summary with `rea inspect-analysis-view`)
    - `rea update`
- **Craft Anything (`storytold/craft-anything`):**
  - Latest GitHub release: **`v0.6.1`** (early alpha).
  - Windows x64 portable zip: `craft-anything-0.6.1-windows-x64-portable.zip` (69,934,191 bytes) + `SHA256SUMS.txt`.
  - Install path: `%LOCALAPPDATA%\Cortexa\tools\craft-anything\0.6.1\`.
  - Verified CLI commands:
    - `craft-anything-cli --version`
    - `craft-anything-cli doctor`
    - `craft-anything-cli commands`
    - `craft-anything-cli mcp`
    - `craft-anything-cli rebuild <target|-> "<request>"` (`--clean-room` default, `--deep`, `--rounds N`, `--continue-in <folder>`, `--project-folder <folder>`, `--existing edit`)

---

## 2. Files to Create or Change

| File | Action | Purpose |
| --- | --- | --- |
| `electron/skills/core/reverse-engineer-anything/SKILL.md` | Create | REA inspection skill (frontmatter <120 chars, verified CLI, safety rules, REA vs Craft table) |
| `electron/skills/core/craft-anything/SKILL.md` | Create | Craft Anything rebuild/study skill (clean-room default, `doctor` gate, background polling, safety rules) |
| `scripts/check-re-tools.ps1` | Create | Read-only PowerShell detector for `rea`, `craft-anything-cli`, optional engines (Hopper/Ghidra/IDA/Kuna), and coding agents |
| `electron-builder.yml` | Edit | Bundle `electron/skills/core` → `skills/core` in `extraResources` |
| `electron/main/ipc/skills-handlers.js` | Edit | Block `skills-load-content` when `skillMeta.enabled === false` |
| `PROJECT_OVERVIEW_A_TO_Z.md` | Edit | Document the new skills, tool install locations, and `scripts/check-re-tools.ps1` |

*(Future phase note: an in-app MCP client can be added later to connect directly to `rea` and `craft-anything-cli mcp` without `os_exec`.)*

---

## 3. Risks & Mitigations
- **Network / proxy blocks:** Downloading from npm or GitHub Releases may fail if blocked; we will stop and report the exact domain.
- **Large REA JSON output:** Full `--json` output can exceed `200,000` chars; the skill playbook will redirect output to a temp JSON file and summarize via `rea inspect-analysis-view`.
- **Craft Anything alpha & coding agent dependency:** If `doctor` finds no signed-in coding agent, `rebuild` cannot run; the skill will switch to inspection-only (`commands` / read-only tools) and report what is missing.
- **Voice turn timeouts:** Direct voice `os_exec` is capped at 10s / 1,000 chars; the skill routes analysis/rebuilds through `parent_delegate_task`.

---

## 4. Rollback Plan
1. `npm.cmd uninstall --global rea-agents`
2. Delete `%LOCALAPPDATA%\Cortexa\tools\craft-anything`
3. Revert repo changes: `git checkout -- electron-builder.yml electron/main/ipc/skills-handlers.js PROJECT_OVERVIEW_A_TO_Z.md` and remove `electron/skills/core/reverse-engineer-anything/`, `electron/skills/core/craft-anything/`, `scripts/check-re-tools.ps1`.

---

## 5. Blocking Questions (Approve Before Phase 1)
1. **Install REA globally (`npm.cmd install --global rea-agents@7.0.0`)?**  
   *Recommendation:* Yes — global npm install puts `rea` in npm's global bin without editing any other agent configs.
2. **Download & extract `craft-anything-0.6.1-windows-x64-portable.zip` to `%LOCALAPPDATA%\Cortexa\tools\craft-anything\0.6.1\` (after `SHA256SUMS.txt` verification)?**  
   *Recommendation:* Yes — portable zip keeps PATH and system settings untouched.
3. **Fix `electron-builder.yml` (`extraResources` for `electron/skills/core`) and `skills-handlers.js` (enforce `enabled` check in `skills-load-content`)?**  
   *Recommendation:* Yes — both are minimal fixes required for packaged-build discovery and UI toggle enforcement in Phase 3/4.
