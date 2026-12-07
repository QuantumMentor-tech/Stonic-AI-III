# Cortexa (`cortexa`) — Complete A-to-Z Project Reference

> **Generated:** 2026-12-07  
> **Workspace:** `d:\App Winrar Files\Stonic AI III`  
> **App Name / Version:** `cortexa` (`Cortexa`) — `v1.0.17`  
> **Author / Publisher:** Usman (`Inventor Usman`)  
> **License:** ISC ([LICENSE](file:///d:/App%20Winrar%20Files/Stonic%20AI%20III/LICENSE))

---

## A. High-Level Overview & Tech Stack

**Cortexa** is an Electron + React + TypeScript desktop AI assistant featuring real-time multimodal voice (Gemini Live API), text chat (Gemini / OpenAI / OpenRouter / Groq / Kimi), background child-agent task delegation, Playwright browser automation (46 tools), OS-level desktop automation, Python wake-word detection, WhatsApp integration, a local PWA mobile remote terminal, and an extensible `SKILL.md` system.

### Core Stack (`package.json`)
- **Desktop Shell:** `electron` (`^34.0.0`), `electron-builder` (`^25.1.8`)
- **Frontend:** `react` (`^19.2.3`), `react-dom` (`^19.2.3`), `typescript` (`^5.7.3`), `vite` (`^6.0.7`), `tailwindcss` (`^3.4.17`), `lucide-react`, `recharts`, `mermaid`, `react-markdown`, `remark-gfm`
- **AI SDKs:** `@google/genai` (`^1.41.0`), `@google/generative-ai` (`^0.24.1`), `js-tiktoken`
- **Automation & OS:** `playwright` (`^1.58.2`), `@jitsi/robotjs` (`^0.6.21`), `screenshot-desktop` (`^1.15.3`), `jimp` (`^1.6.0`), `systeminformation` (`^5.31.1`), `open`
- **Audio / Wake-Word:** `@picovoice/porcupine-node`, `@picovoice/pvrecorder-node`, `node-record-lpcm16`, plus Python `wake_word_bg.py` (`speech_recognition` + `pyaudio`)
- **Document Parsing & Server:** `pdf-parse` (`^2.4.5`), `mammoth` (`^1.11.0`), `exceljs` (`^4.4.0`), `express` (`^5.2.1`), `axios`, `cors`, `dotenv`, `qrcode`, `mime-types`

### Scripts (`package.json`)
- `npm run dev` — Vite dev server (`127.0.0.1:5173`)
- `npm run build` — `tsc && vite build` (outputs to `dist/`)
- `npm run preview` — `vite preview`
- `npm run electron:dev` — Runs Vite + Electron concurrently in development mode
- `npm run electron:build` — Builds frontend and packages NSIS installer via `electron-builder` (outputs to `dist_electron/`)
- `npm run download:browser` — Runs `scripts/download-browser.js` to install Playwright Chromium into `browsers/`
- `run.bat` — Windows quick-start launcher (clears `ELECTRON_RUN_AS_NODE`, installs `node_modules` if missing, launches `electron:dev`)

### Environment Variables (`.env.example`)
- `GEMINI_API_KEY`
- `OPENAI_API_KEY`
- `OPENROUTER_API_KEY`
- `GROQ_API_KEY`
- `KIMI_API_KEY`

---

## B. Top-Level Directory Map

| Path | Purpose |
| --- | --- |
| `src/` | React + TypeScript frontend UI, hooks, AI tools, executors, and config |
| `electron/` | Electron main process, preload bridge, IPC handlers, services, PWA, core skills |
| `public/` | Static assets (`logo.png`, `audio-processor-worklet.js`, `admin/index.html`, `public/audio/*.wav`) |
| `audio/` | Root WAV sound effects (`access_granted.wav`, `action.wav`, `alert.wav`, `apperance_loading.wav`, `button.wav`, `hover.wav`, `hover_button.wav`, `initialize.wav`, `loading.wav`, `mic.wav`, `trading.wav`, `websearch.wav`) |
| `scripts/` | `download-browser.js`, `generate-keys.js` (Supabase license key generator), `apply-logo.js` (multi-res `.ico` and PNG icon generator), `check-re-tools.ps1` (read-only detector for `rea`, `craft-anything-cli`, optional native engines, and coding agents) |
| `bin/` | `cloudflared.exe` tunnel binary |
| `browsers/` | Local Playwright Chromium binaries (bundled as `extraResources` in `electron-builder.yml`) |
| `browser-ai-terminal/` | Standalone TypeScript CLI AI browser agent (`@google/genai` + `playwright`) |
| `Browser_agent/` | Standalone Python + TypeScript browser/desktop agent workspace (`vitest`, `openai`, `playwright`, `@nut-tree-fork/nut-js`, `openclaw-extracted/`) |
| `gemini-live-multimodal-lab/` | Separate Vite + React + `@google/genai` multimodal lab app |
| `older versionn/` | Legacy snapshot of an earlier `src/` tree kept for reference |
| `ui-ux-pro-max-skill/` | Vendored UI/UX Pro Max skill repo (CLI, CSV datasets, templates, Python scripts) |
| `Documents/` | Local workspace notes (`Documents/Cortexa_Notes/MindMap_Time_Connection.md`) |
| `reports/` | `reports/project-structure-audit.md` (earlier 2026-03-09 audit) |
| `screenshot/` | Debug text logs (`context_plan.txt`, `line.txt`, `logs.txt`, `observation.txt`, `reseerch.txt`) |
| `dist/` / `dist_electron/` | Production Vite build and packaged Electron installer outputs |
| `.electron-staging/` / `.wwebjs_cache/` | Build staging & WhatsApp Web JS cache artifacts |

---

## C. Electron Backend (`electron/`)

### 1. Main Entry & Window Architecture (`electron/main.js`, 1,032 lines)
- **Single-Instance Lock:** Enforced via `app.requestSingleInstanceLock()`, focusing `mainWindow` on `second-instance`.
- **Windows:**
  - `createWindow()` — Frameless main window (`1200x800`, maximized on `ready-to-show`, `contextIsolation: true`, `webviewTag: true`, `webSecurity: false`). Loads `http://localhost:5173` in dev or a local HTTP production server (`productionPort = 45678`) in production so YouTube embeds are not blocked by `file://`.
  - `createVideoWindow(videoId)` — Transparent always-on-top floating YouTube player (`?videoId=...&mode=player`).
  - `createBrowserWindow(url)` — Neural browser window (`?mode=browser`, `webviewTag: true`), triggered via `open-cortexa-neural-browser` / `sync-cortexa-neural-browser`.
- **CSP & Vertex WebSocket Header Injection:** Configures permissive CSP headers for embeds and injects `Authorization: Bearer <currentVertexToken>` on `wss://*.aiplatform.googleapis.com/*` and `wss://generativelanguage.googleapis.com/*`.
- **Wake-Word Subprocess (`startWakeWordDetector`):** Spawns `python wake_word_bg.py`, parses JSON lines (`WAKE_WORD`, `INFO`, `ERROR`), and forwards them to the renderer via `wake-word-detected`.
- **Core IPC Handlers in `electron/main.js`:**
  - Window & Links: `open-external-link`, `play-youtube-video`, `close-window`, `minimize-window`, `open-neural-browser`, `get-app-version`
  - Persistence (`userData` JSON): `get-stored-user`, `get-custom-models`, `save-custom-models`, `load-memories`, `save-memories`, `load-user-profile`, `save-user-profile`, `load-dashboard-settings`, `save-dashboard-settings`, `fetch-dashboard-data`, `load-history`, `save-history`, `clear-history`, `load-chats`, `save-chats`, `load-history-settings`, `save-history-settings`, `load-contacts`, `save-contacts`, `load-notes`, `save-notes`, `load-tasks`, `save-tasks`, `load-imported-folders`, `save-imported-folders`
  - Bootstrap & Vault: `read-bootstrap-files`, `write-bootstrap-file`, `get-documents-path`, `get-notes-path`, `get-cortexa-data-path`, `initialize-vault`, `open-vault-folder`, `pick-folder`
  - Keys & Preferences: `get-gemini-token`, `save-gemini-token`, `register-vertex-token`, `get-groq-token`, `save-groq-token`, `get-openai-token`, `save-openai-token`, `get-openrouter-token`, `save-openrouter-token`, `get-kimi-token`, `save-kimi-token`, `get-thinking-enabled`, `save-thinking-enabled`, `get-prefer-direct-gemini`, `save-prefer-direct-gemini`, `get-voice-assistant-mode`, `save-voice-assistant-mode`, `get-voice-provider`, `save-voice-provider`

### 2. Preload Bridge (`electron/preload.js`)
Exposes `window.electronAPI`:
- `onUpdateLog(callback)`
- `setZoomFactor(factor)` / `getZoomFactor()`
- `invoke(channel, ...args)`
- `send(channel, ...args)`
- `on(channel, callback)` (returns unsubscribe function)

### 3. Bootstrap & Shared Paths
- `electron/main/bootstrap/cortexa-bootstrap.js`: Creates `Documents/Cortexa Data/.cortexa/`, `.cortexa/memory/`, and default `USER.md` & `MEMORY.md`.
- `electron/main/bootstrap/migrate-legacy-data.js`: Idempotent legacy migration from `stonic_dsktp` / `Stonic Data` / `Stonic_Vault` / `Stonic_Notes` / WhatsApp session on startup.
- `electron/main/shared/paths.js`: `createPaths(app)` returning all `userData` JSON file paths and `Documents/Cortexa_Vault`.

### 4. Domain IPC Modules (`electron/main/ipc/`)
- `index.js`: Registers `registerSystemHandlers()`, `registerSkillsHandlers()`, `registerSoulHandlers()`, `registerCompanionHandlers()`, and `registerWhatsappHandlers()`.
- `soul-handlers.js`: `read-soul`, `write-soul`, `reset-soul`, `export-soul`, `import-soul` — manages `Documents/Cortexa Data/.cortexa/SOUL.md` with atomic writes, `.bak` backup, 8 KB cap, control-char stripping, and corrupt recovery.
- `companion-handlers.js`: `companion-list`, `companion-get-settings`, `companion-save-settings`, `companion-save-persona`, `companion-delete-persona`, `companion-set-active`, `companion-export`, `companion-delete-all` — manages `Documents/Cortexa Data/.cortexa/personas/*.md` (8 KB cap, atomic writes, 6 starter adult personas, 18+ gate) and `companion-settings.json`.
- `system-handlers.js` (617 lines):
  - `get-openrouter-models`
  - `system-fs-op` (with relative/template path resolution into `Documents/Cortexa Data`)
  - `system-open`, `system-exec-command`, `system-cancel-command` (supports Windows `taskkill /T /F`)
  - `web-search`, `search-files-content`, `save-image`, `read-file-content` (supports PDF via `pdf-parse` and DOCX via `mammoth`), `pick-and-read-files`
  - `clipboard-read`, `clipboard-write`, `get-screen-sources`, `send-notification`, `http-fetch`
  - `get-detailed-system-info`, `window-control`, `get-processes`, `kill-process`, `send-whatsapp-keyboard`, `open-windows-mic-privacy`
- `skills-handlers.js` (256 lines):
  - `skills-get-all`, `skills-load-content`, `skills-save`, `skills-delete`, `skills-toggle`
  - Reads core skills (`electron/skills/core/` or `resourcesPath/skills/core/`) and custom skills (`Documents/Cortexa Data/skills/custom/`), parsing YAML frontmatter in `SKILL.md`.
- `whatsapp-handlers.js` (313 lines) & `electron/services/whatsapp-manager.js` (641 lines):
  - `whatsapp-init`, `whatsapp-get-state`, `get-whatsapp-settings`, `save-whatsapp-settings`, `whatsapp-logout`, `whatsapp-send-reply`, `remote-access-status`, `send-whatsapp-keyboard`.

### 5. Browser & Desktop Automation Services (`electron/services/`)
- `browser-manager.js` (2,478 lines): Playwright Chromium manager with persistent profile (`userData/browser-data`) and structured JSON responses. Registers **46 IPC handlers**:
  - Navigation: `browser-navigate`, `browser-go-back`, `browser-go-forward`, `browser-reload`
  - Observation: `browser-snapshot`, `browser-get-html`, `browser-query-selector`, `browser-extract`, `browser-screenshot`
  - Interaction: `browser-click`, `browser-type`, `browser-fill-form`, `browser-hover`, `browser-select`, `browser-press-key`, `browser-scroll`, `browser-scroll-into-view`, `browser-highlight`, `browser-drag-drop`
  - Sync & Script: `browser-wait`, `browser-execute-script`
  - Files, Downloads, Dialogs, PDF: `browser-upload-file`, `browser-wait-download`, `browser-download-by-click`, `browser-handle-dialog`, `browser-save-pdf`
  - Cookies & Storage: `browser-get-cookies`, `browser-set-cookie`, `browser-clear-cookies`, `browser-get-storage`, `browser-set-storage`, `browser-clear-storage`
  - Emulation & Network: `browser-resize-viewport`, `browser-emulate-device`, `browser-emulate-color-scheme`, `browser-set-offline`, `browser-set-extra-headers`, `browser-set-http-credentials`, `browser-set-geolocation`
  - Debugging & Tabs: `browser-get-console`, `browser-get-errors`, `browser-get-tabs`, `browser-switch-tab`, `browser-new-tab`, `browser-close-tab`, `browser-close`
- `desktop-manager.js` (424 lines): OS automation via `@jitsi/robotjs` and `screenshot-desktop` (resizes to max 1280px width and compresses to JPEG quality 50 via `jimp`):
  - `desktop-screenshot`, `desktop-mouse-move`, `desktop-mouse-click`, `desktop-mouse-drag`, `desktop-scroll`, `desktop-get-active-window`, `desktop-list-windows`, `desktop-open-application`

### 6. PWA & Core Skills
- `electron/pwa/`: `index.html`, `app.js`, `style.css`, `sw.js`, `manifest.json`, `icon-192.png`, `icon-512.png`, `logo.png` — mobile web bridge UI ("Cortexa Remote").
- `electron/skills/core/`:
  - `browser-file-upload/SKILL.md` — built-in browser file upload playbook
  - `reverse-engineer-anything/SKILL.md` — REA CLI inspection skill (`rea-agents@7.0.0`, installed globally)
  - `craft-anything/SKILL.md` — Craft Anything CLI skill (`craft-anything-cli 0.6.1`, installed under `%LOCALAPPDATA%\Cortexa\tools\craft-anything\0.6.1\`)

---

## D. React Frontend (`src/`)

### 1. Entry & Types
- `src/main.tsx`, `src/index.css`, `src/vite-env.d.ts`
- `src/types.ts`: `ToolTrace`, `MessageStepType` (`'thinking' | 'response' | 'action' | 'status'`), `MessageStep`, `Message`, `Chat`, `ConnectionStatus`, `AudioConfig`
- `src/types/gemini-live.ts`: Voice live session, bootstrap, and delegation types
- `src/App.tsx` (293 lines): Switches between main desktop shell, `?mode=player`, and `?mode=browser`.

### 2. Configuration (`src/config/`)
- `models-config.ts`:
  - `MAIN_ASSISTANT_MODEL_ID = 'gemini-3.8-live'` (131,072 tokens, GA live multimodal)
  - `CHILD_AGENT_MODEL_ID = 'gemini-3.5-flash'` (1,048,576 tokens, fast Flash + typed-chat fallback)
- `gemini-config.ts`: Exports `getVoiceTools`, `getVoiceSystemInstruction`, `getChatSystemInstruction`, `getActiveTools`, and `getDelegationSystemInstruction` (includes `EXPLORE-FIRST PROTOCOL` and `SKILL PLAYBOOK` rules for `CORTEXA Worker`).
- `voice-assistant-mode.ts`: `VoiceAssistantMode = 'unified'`
- `voice-assistant-config.ts` & `voice-assistant-prompts.ts`: Unified voice assistant prompt & tool wiring.

### 3. AI Tools, Guardrails & Executors (`src/ai-tools/`)
- **Definitions (`src/ai-tools/`):**
  - `runtime-tools.ts`: `os_exec`, `os_process`
  - `fs-tools.ts`: `fs_read`, `fs_write`, `fs_edit`
  - `browser-tools.ts`: All 46 `browser_*` tools
  - `orchestration-tools.ts`: `parent_delegate_task`, `parent_list_tasks`, `parent_inspect_task`, `parent_stop_task`, `parent_restart_task`, `query_user_profile`, `update_user_profile`, `store_memory`, `query_memory`, `query_recent_chat`, `ask_user`, `load_skill`, `end_session`, `print_news`, `manage_notes`, `manage_tasks`, `send_whatsapp`, `delegate_task`, `stop_chatbot`
  - `system-tools.ts`: `take_screenshot`, `clipboard_read`, `clipboard_write`, `send_notification`
  - `visual-tools.ts`: `generate_diagram`, `generate_image`, `play_youtube_video`
  - `web-search-tools.ts`: `web_search`
- **Tool Sets (`src/ai-tools/index.ts`):**
  - `ALL_AI_TOOLS`, `CHATBOT_AI_TOOLS` (excludes worker-disallowed orchestration tools), `VOICE_UNIFIED_TOOLS`, plus `convertToGeminiFormat` and `getOpenAIResponsesTools`.
- **Dispatcher (`src/ai-tools/dispatcher.ts`):** Routes tool calls to `executors/` and tracks consecutive failures per tool (`FAILURE_ALERT_THRESHOLD = 3`).
- **Guardrails (`src/ai-tools/guardrails.ts`):** Direct-voice limits (`DIRECT_VOICE_MAX_TOOL_CALLS_PER_TURN = 8`, `DIRECT_VOICE_MAX_OUTPUT_CHARS = 1000`, `DIRECT_VOICE_EXEC_TIMEOUT_MS = 10_000`) and strips large binary/HTML fields (`image`, `base64`, `inlineData`, `html`, `dom`, etc.).
- **Executors (`src/ai-tools/executors/`):** `runtime-executor.ts`, `fs-executor.ts`, `orchestration-executor.ts`, `browser-executor.ts`, `manager.ts`, `web-search-executor.ts`, `executor.ts`, `system-executor.ts`.

### 4. Hooks & Libraries (`src/hooks/`, `src/lib/`)
- `useAppLogic.ts` (945 lines): Central state coordinator composing `useMemoryVault.ts` and `useModelManager.ts`.
- `useGeminiLive.ts` (1,142 lines) + `src/hooks/gemini-live/` (`connectGemini.ts`, `connectTypes.ts`, `constants.ts`, `utils.ts`): Live audio/WebSocket session, token budgeting, bootstrap turn injection, and delegation completion feedback.
- `useTextAgent.ts` (840 lines) + `src/hooks/text-agent/` (`types.ts`, `utils.ts`): Multi-turn text agent supporting Google Gemini and OpenAI Responses APIs with retry, timeout, and step streaming.
- `src/services/soul/buildSoulPrompt.ts`: Parses/serializes `SOUL.md` YAML frontmatter + sections, provides 6 presets (`balanced`, `concise-coder`, `warm-companion`, `strict-analyst`, `witty-partner`, `executive-brief`), and compiles bounded `voice` / `text` / `delegate` Soul prompt blocks with a companion slot and safety reminder.
- `src/services/soul/buildCompanionPrompt.ts` & `loadActiveCompanion.ts`: Parses/serializes `personas/*.md`, injects the mandatory non-editable `COMPANION_SAFETY_CONTRACT` + Competence Rules across `voice` / `text` / `delegate` variants, and handles `"normal mode"` / `"stop roleplay"` deactivation.
- `src/services/voice/voiceProvider.ts`: `VoiceProvider` boundary exposing all 30 official Gemini prebuilt studio voices and Gemini TTS (`gemini-3.8-flash-tts`) voice preview.
- `executeDelegation.ts` (633 lines): Child-agent execution loop (`MAX_TURNS = 50`, `DELEGATION_TIMEOUT_MS = 1800000`) with parent-facing summary/handoff formatting.
- `useAudio.ts`, `useZoom.ts`
- `src/lib/`: `background-agent-gateway.ts` (in-memory pub/sub run registry), `voice-delegation-manager.ts` (concurrency limit `MAX_CONCURRENT_VOICE_DELEGATIONS = 2`, task fingerprinting/locking), `live-error-classifier.ts` (error classification, key redaction, exponential backoff), `gemini-models-service.ts` (live Models API fetch & stale-model migration), `agent-utils.ts`, `audio-helpers.ts`, `audio-player.ts`, `audio-utils.ts`, `dashboard.ts`, `genai.ts`, `token-utils.ts`.

### 5. UI Components (`src/components/`)
- **Layout (`src/components/layout/`):** `MainLayout.tsx`, `Navbar.tsx`, `LeftSidebar.tsx`, `CenterPanel.tsx`, `RightPanel.tsx`, `RadarMap.tsx`
- **Dashboard (`src/components/dashboard/`):** `SubAgentsPanelNew.tsx`, `TopControls.tsx`, `VisualHubPanel.tsx`
- **Modals (`src/components/modals/`):** `ContactsModal.tsx`, `DashboardSettingsModal.tsx`, `HistoryModal.tsx`, `MemoryModal.tsx`, `SecretKeyModal.tsx`, `SettingsModal.tsx`, `UserProfileModal.tsx`
- **Modules (`src/components/modules/`):** `ActionBlock.tsx`, `AgentActionDetails.tsx`, `AIGlobePortal.tsx`, `BackgroundAgentsIndicator.tsx`, `ChatMessageSteps.tsx`, `EmbeddedBrowser.tsx`, `FolderExplorer.tsx`, `LoadingScreen.tsx`, `MarkdownWorkspace.tsx`, `NotesSection.tsx`, `SidebarLeft.tsx`, `SidebarRight.tsx`, `SidebarRightHistory.tsx`, `StatusChip.tsx`, `SubAgentsPanel.tsx`, `SystemConnections.tsx`, `SystemControls.tsx`, `TasksSection.tsx`, `TasksWorkspace.tsx`, `ThinkingBlock.tsx`, `VisualHub.tsx`, `YouTubePlayer.tsx`, plus `settings/` (`ApiKeysSection.tsx`, `GeneralSection.tsx`, `MicrophoneSection.tsx`, `SettingsUIComponents.tsx`) and `sidebar-right/` (`ChatContextBar.tsx`, `ChatInputBox.tsx`, `ChatMessageList.tsx`).
- **Voice & Visuals:** `voice/AICore.tsx`, `voice/TranscriptTerminal.tsx`, `ui/HolographicCard.tsx`, `ui/NeonButton.tsx`, `DotGlobe.tsx`, `LogTerminal.tsx`, `ParticleSphere.tsx`, `SkillsManager.tsx`, `SoulManager.tsx`, `soul/CompanionsTab.tsx`, `TodayHeadlines.tsx`, `Transcript.tsx`, `VoiceOrb.tsx`.

---

## E. Secondary Subprojects & Auxiliary Folders

1. **`browser-ai-terminal/`**
   - Standalone ESM TypeScript CLI agent (`@google/genai`, `playwright`, `dotenv`).
   - Files: `src/index.ts`, `src/agent.ts`, `src/prompts.ts`, `src/tools/browser-manager.ts`, `src/tools/definitions.ts`, `src/tools/executor.ts`.
2. **`Browser_agent/`**
   - Dual Python + TypeScript browser & desktop agent project (`browser-agent-ts` + Python scripts).
   - TypeScript (`Browser_agent/src/`): `agent-backend.ts`, `browser-engine.ts`, `browser-tools.ts`, `cli.ts`, `desktop-tools.ts`, `electron-adapter.ts`, `index.ts`, `security.ts`, `snapshot.ts`, `tool-definitions.ts`, `types.ts` (uses `openai`, `playwright`, `@nut-tree-fork/nut-js`, tested with `vitest`).
   - Python: `main.py`, `agent.py`, `browser_engine.py`, `browser_tools.py`, `pc_tools.py`, `security.py`, `snapshot.py` (`requirements.txt`: `playwright`, `openai`, `python-dotenv`, `Pillow`, `rich`).
   - Also contains `openclaw-extracted/` reference modules.
3. **`gemini-live-multimodal-lab/`**
   - Standalone Vite + React 19 + Tailwind v4 + `@google/genai` + `express` lab (`dev` on port 3000).
4. **`older versionn/`**
   - Archived snapshot of an earlier `src/` layout (includes `useGestureControl.ts`, `gemini-tool-runner.ts`, `live-attachment-context.ts`, `App_fix_destructure.txt`).
5. **`ui-ux-pro-max-skill/`**
   - Vendored UI/UX Pro Max skill package with CLI (`cli/`), CSV knowledge bases (`src/ui-ux-pro-max/data/`), Python search/design-system scripts, and multi-platform templates.
6. **`Documents/`, `reports/`, `screenshot/`, `wake_word_bg.py`, `stt_test.py`**
   - Local notes, March 2026 audit report ([project-structure-audit.md](file:///d:/App%20Winrar%20Files/Stonic%20AI%20III/reports/project-structure-audit.md)), debug logs, and Python speech/wake-word utilities.

---

## F. Current Health & Notes
- **TypeScript (`npx.cmd tsc --noEmit`):** Passes cleanly (exit code `0`).
- **Git Working Tree:** Clean (`git status -s` returned no pending changes prior to creating this document).
- **Large Files to Keep in Mind for Future Refactors:**
  - `electron/services/browser-manager.js` (2,478 lines)
  - `src/hooks/useGeminiLive.ts` (1,142 lines)
  - `electron/main.js` (1,032 lines)
  - `src/hooks/useAppLogic.ts` (945 lines)
  - `src/hooks/useTextAgent.ts` (840 lines)
