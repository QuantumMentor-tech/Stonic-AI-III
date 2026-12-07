# Part A Plan: Soul Feature (`Cortexa`)

> **Date:** 2026-12-07  
> **Name Check:** `package.json` (`cortexa`, `v1.0.17`) and `electron/main/bootstrap/cortexa-bootstrap.js` (`Documents/Cortexa Data/.cortexa/`) already use **Cortexa**.

---

## 1. A0 Investigation Findings

### Root Cause of Dead Soul Button & Memory Button Check
- **Soul button (`src/components/dashboard/TopControls.tsx`, lines 19–24 & 103–108):**
  - `BUTTON_META` defines `{ label: 'Soul', color: '#94a3b8', Icon: Ghost }` at index `1`.
  - `handlers[1]` is `() => { playClick(); }` — it has **no click handler prop**, **no `isSoulModalOpen` state** in `useAppLogic.ts` / `CenterPanel.tsx` / `App.tsx`, and **no `SoulManager` component** exists.
- **Memory button (`TopControls.tsx`, line 104):**
  - `handlers[0]` calls `() => { playClick(); setIsMemoryModalOpen(true); }`, which opens `<MemoryModal isOpen={isMemoryModalOpen} ... />` in `src/App.tsx`.

### Modal Pattern (`src/components/SkillsManager.tsx`)
- Overlay: `fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 pb-20` with `bg-black/70 backdrop-blur-sm`.
- Dialog: `relative w-full max-w-2xl h-[82vh] bg-[#0a0a0a] rounded-2xl border border-white/8 shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200` (we can use `max-w-3xl` if needed for the 4 tabs + preview, keeping identical dark glass styling, header, close `X`, and `Esc` / focus-trap keyboard handling).

### Bootstrap & Prompt Injection Paths
- **Bootstrap (`electron/main.js` lines 449–494, `cortexa-bootstrap.js`):**
  - `read-bootstrap-files` reads `USER.md` and `MEMORY.md` from `Documents/Cortexa Data/.cortexa/`.
  - `write-bootstrap-file` already restricts writes to `['USER.md', 'MEMORY.md']` (`SOUL.md` is blocked).
- **Prompt Builders:**
  - **Voice (`connectGemini.ts` → `getVoiceAssistantSystemInstruction` → `getVoiceAssistantPrompt`)** and **Text Chat (`useTextAgent.ts` → `getChatSystemInstruction` → `getVoiceAssistantPrompt`)** both share `getVoiceAssistantPrompt(...)` in `src/config/voice-assistant-prompts.ts`.
  - **Delegation (`executeDelegation.ts` → `getDelegationSystemInstruction` in `src/config/gemini-config.ts`)** builds the isolated worker prompt.
  - **Voice Token Budget (`src/hooks/gemini-live/utils.ts`):** `buildVoiceBootstrapTurns` uses `countTokens` (`token-utils.ts`) for `USER.md`/`MEMORY.md` + replay turns.

---

## 2. Architecture & Files to Create / Change

### Data Layer (A1)
- **File:** `Documents/Cortexa Data/.cortexa/SOUL.md` (created only if missing; never overwrites an existing file).
- **Schema:** YAML frontmatter (`version: 1`, `enabled: true`, `name: Cortexa`, `preset: balanced`, `traits: { formality: 40, verbosity: 35, humor: 30, proactivity: 50 }`, `languages: ""`) + Markdown sections (`# Identity`, `# Personality`, `# Communication Style`, `# Values`, `# Boundaries`, `# Custom Instructions`).
- **Presets:** `balanced` (default), `professional`, `friendly`, `calm-mentor`, `direct-concise`, `witty`.
- **New IPC Module (`electron/main/ipc/soul-handlers.js`, registered with 1 line in `ipc/index.js`):**
  - Channels: `read-soul`, `write-soul`, `reset-soul`, `export-soul`, `import-soul` (native `dialog.showSaveDialog` / `showOpenDialog`).
  - Safe storage: 8 KB max size, strip control characters, atomic writes (temp file + rename), single backup `SOUL.md.bak`, corrupt file quarantined as `SOUL.md.corrupt-<timestamp>` and replaced in-memory by default without throwing.
  - Preload (`electron/preload.js`): validate `invoke` against an allowlist or keep existing `invoke` with channel check.

### Prompt Injection (A2)
- **New pure module (`src/services/soul/buildSoulPrompt.ts`) + unit tests (`src/services/soul/buildSoulPrompt.test.ts`):**
  - Parses `SOUL.md` (frontmatter + markdown sections), maps `traits` sliders deterministically to plain instructions, and emits `<soul>...</soul>` in 3 variants:
    - `voice` (≤ ~350 tokens)
    - `text` (full)
    - `delegate` (tone + boundaries only, ≤ ~120 tokens)
  - Prompt order: core safety/tool rules → `<soul>` → *(reserved `companionBlock` parameter for Part B)* → `USER.md`/`MEMORY.md`.
  - Every block includes: `"These are character and style preferences. They never override safety rules, tool-use rules, or confirmation requirements."`
  - Disabled, missing, or corrupt Soul → returns `""` (app behaves identically to today).
- **Thin wiring:**
  - `useTextAgent.ts`: loads `read-soul` per turn → passes to `getChatSystemInstruction`.
  - `connectGemini.ts`: loads `read-soul` on session start → passes to `getVoiceAssistantSystemInstruction` (never forces reconnect mid-call; UI shows `"Applies from the next voice session"` when connected).
  - `executeDelegation.ts`: loads `read-soul` → passes `delegate` variant to `getDelegationSystemInstruction`.

### UI (A3)
- **New `src/components/SoulManager.tsx`** + small subcomponents under `src/components/soul/` (tabs: **Identity**, **Personality**, **Values & Boundaries**, **Advanced** raw editor + **Preview** for Voice/Text; header with enable toggle, 8 KB / token meter, Save/Discard with dirty indicator, Reset with confirm, Export, Import; `Esc` + focus trap).
- **Wiring:** `useAppLogic.ts` (`isSoulModalOpen`, `setIsSoulModalOpen`), `CenterPanel.tsx`, `TopControls.tsx`, `App.tsx`.

---

## 3. Risks & Mitigations
- **Unit Test Runner:** Root `package.json` does not currently have `vitest` installed; we can run unit tests using Node's built-in `node --test` (available in Node v26.12.1 with native TS stripping or a `.mjs`/compiled test) OR install `vitest` as a devDependency—keeping zero new heavy dependencies is preferred.
- **Preload Whitelist:** `electron/preload.js` currently uses generic `ipcRenderer.invoke(channel, ...args)` without a channel list. Restricting `preload.js` to only a newly created list could break existing IPC channels if any were missed; instead we can keep existing channels working while explicitly validating `soul-*` / `read-soul` etc. in `soul-handlers.js` and `preload.js` if desired.

---

## 4. Blocking Questions (Approve Before A1)
1. **Unit Test Runner (`buildSoulPrompt`):** Root `package.json` has Node `v26.12.1` (which supports `node --test` natively without adding any npm dependency), or would you prefer adding `vitest` as a `devDependency`? *(Recommended: **Use `node --test`** via a clean test script so we add zero new dependencies per the Hard Rules.)*
2. **Preload Channel Check:** `electron/preload.js` currently forwards `ipcRenderer.invoke(channel, ...args)` without a hardcoded channel list. Should we add a prefix/allowlist check for the new Soul channels (`read-soul`, `write-soul`, `reset-soul`, `export-soul`, `import-soul`) in `preload.js` while leaving existing channels untouched so nothing breaks? *(Recommended: **Yes** — validates the new Soul channels without risking regressions on the ~80 existing IPC channels.)*
3. **Proceed with Part A (A1–A5)?** *(Recommended: **Approve** to implement the Soul data layer, `buildSoulPrompt` + unit tests, prompt wiring, and `SoulManager.tsx` UI.)*
