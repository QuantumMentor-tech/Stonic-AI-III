# Project Structure Audit

Workspace: `c:\Users\USMAN\Desktop\Stonic_dsktp`
Scan date: 2026-03-09
Files scanned: 213
Excluded from scan: `node_modules/`, `dist/`, `build/`, `coverage/`

## 1. Large Files List

### Files over 1500 lines

| File | Path | Lines | Current module/folder | Type | Refactor target |
| --- | --- | ---: | --- | --- | --- |
| `package-lock.json` | `package-lock.json` | 15353 | root | generated dependency lockfile | No |
| `main.js` | `electron/main.js` | 2626 | `electron` | handwritten application entrypoint | Yes |
| `package-lock.json` | `browser-ai-terminal/package-lock.json` | 1579 | `browser-ai-terminal` | generated dependency lockfile | No |

### Watchlist: files over 1000 lines but under 1500

| File | Path | Lines | Current module/folder | Why it matters |
| --- | --- | ---: | --- | --- |
| `useGeminiLive.ts` | `src/hooks/useGeminiLive.ts` | 1241 | `src/hooks` | One hook owns connection state, audio flow, token budgets, history sync, tool dispatch, and UI state. |
| `manager.ts` | `src/ai-tools/executors/manager.ts` | 1034 | `src/ai-tools/executors` | A single browser automation manager concentrates lifecycle, tab state, snapshots, actions, and logging. |
| `browser-manager.ts` | `browser-ai-terminal/src/tools/browser-manager.ts` | 1034 | `browser-ai-terminal/src/tools` | Same growth pattern as the app-side executor manager. |

## 2. Problem Analysis

### `electron/main.js` (`electron`, 2626 lines)

#### Why it became too large

- The file acts as both the Electron bootstrap and the application's service composition root.
- Almost all `ipcMain.handle(...)` registrations live inside one `registerHandlers()` function, so every new feature was added to the same file.
- It mixes infrastructure concerns with application logic:
  - window creation and production HTTP serving
  - permission and CSP policy
  - auth and subscription flows
  - Google OAuth and OpenAI realtime bridging
  - filesystem, vault, notes, chats, contacts, tasks, settings
  - system tools, command execution, web search, screenshots, file parsing
  - skills management
  - WhatsApp integration and keyboard automation
  - updater lifecycle and wake-word process management
- Security-sensitive operations are interleaved with unrelated UI support handlers, which makes review harder and increases regression risk.
- Path resolution, token storage, JSON persistence, network calls, and OS automation are duplicated inline instead of being wrapped in reusable infrastructure services.

#### Responsibility map inside the current file

- App bootstrap and process globals: lines 1-167
- Window creation and production server: lines 168-318
- Permission setup and path helpers: lines 319-361
- IPC handler registration: lines 362-2410
- Wake word process lifecycle: lines 2414-2444
- App/window lifecycle, single-instance lock, CSP, updater events: lines 2445-2626

#### Architectural issues created by the current shape

- Maintainability: a small feature change requires touching a very high-risk file.
- Security: `system-exec-command`, filesystem operations, OAuth, notification, clipboard, and automation handlers sit beside each other without a narrow boundary.
- Scalability: the only extension pattern is "add another handler to `main.js`".
- Readability: domain intent is buried under implementation details and repeated JSON/file boilerplate.
- Testability: most logic is not isolated from Electron runtime objects, so unit testing is difficult.

### `package-lock.json` files

#### Why they are large

- They are generated manifests that record the full resolved dependency graph.
- Their size tracks dependency count, not poor source organization.

#### Refactor decision

- Do not split or hand-edit them.
- Keep them generated, review changes via dependency diffs, and minimize dependency sprawl instead of "refactoring" the files.

### Watchlist analysis

#### `src/hooks/useGeminiLive.ts`

- The hook owns too many responsibilities for one React hook:
  - provider selection
  - Gemini/OpenAI connection setup
  - streaming state
  - token budgeting
  - history persistence
  - tool dispatch
  - voice request accounting
  - reconnection strategy
- It is already partially being extracted into `src/hooks/gemini-live/`, which is the correct direction.

#### `src/ai-tools/executors/manager.ts`

- It concentrates browser lifecycle, tab management, snapshot extraction, logging, element references, and tool execution.
- The duplicated architecture with `browser-ai-terminal/src/tools/browser-manager.ts` indicates a missing shared abstraction.

## 3. Proposed Modular Structure

### Refactor target: `electron/main.js`

Proposed split with clean boundaries:

```text
electron/
  main/
    index.js
    bootstrap/
      app-bootstrap.js
      window-factory.js
      production-server.js
      single-instance.js
    lifecycle/
      app-lifecycle.js
      wake-word-service.js
      updater-lifecycle.js
    security/
      session-permissions.js
      content-security-policy.js
      safe-command-runner.js
      path-guard.js
    shared/
      paths.js
      json-store.js
      ipc-registry.js
    realtime/
      openai-realtime-bridge.js
    ipc/
      index.js
      auth.handlers.js
      oauth.handlers.js
      profile.handlers.js
      storage.handlers.js
      bootstrap-files.handlers.js
      vault.handlers.js
      model-settings.handlers.js
      system-files.handlers.js
      system-runtime.handlers.js
      search.handlers.js
      file-reader.handlers.js
      skills.handlers.js
      clipboard.handlers.js
      screenshot.handlers.js
      notification.handlers.js
      processes.handlers.js
      whatsapp.handlers.js
      input-automation.handlers.js
      updates.handlers.js
```

### Module responsibilities

- `bootstrap/index.js`
  - Electron entrypoint only.
  - Creates dependencies, builds the window, wires lifecycle hooks.
- `bootstrap/window-factory.js`
  - Owns `BrowserWindow` construction and dev/prod URL loading.
- `bootstrap/production-server.js`
  - Owns localhost file serving for production embeds.
- `security/session-permissions.js`
  - Owns `setPermissionRequestHandler`.
- `security/content-security-policy.js`
  - Owns header mutation and file-protocol CSP exceptions.
- `security/safe-command-runner.js`
  - Wraps `exec` with allowlists, timeouts, output truncation, and audit logging.
- `security/path-guard.js`
  - Centralizes path normalization and traversal protection for all file handlers.
- `shared/paths.js`
  - Central home for `getMemoryPath()`, `getChatsPath()`, `getGoogleAuthPath()`, etc.
- `shared/json-store.js`
  - Generic `readJson`, `writeJson`, `deleteIfExists`, `ensureDir` helpers.
- `realtime/openai-realtime-bridge.js`
  - Owns websocket session map, connect/send/disconnect, cleanup.
- `ipc/*.handlers.js`
  - Thin adapter layer only.
  - Receives Electron IPC calls, validates input, delegates to services/repositories, returns DTOs.
- `lifecycle/updater-lifecycle.js`
  - Owns `autoUpdater` events, retries, and renderer notifications.
- `lifecycle/wake-word-service.js`
  - Owns Python process spawn, stdout parsing, cleanup.

## 4. Recommended Folder Architecture

This keeps behavior identical but gives each layer one job.

```text
/
  electron/
    main/
      index.js
      bootstrap/
      lifecycle/
      security/
      realtime/
      ipc/
      shared/
    preload.js
    services/
      auth-service.js
      browser-manager.js
      desktop-manager.js
      remote-access.js
      whatsapp-manager.js
    pwa/
  src/
    ai-tools/
      executors/
      browser/
      shared/
    components/
      layout/
      modals/
      modules/
      ui/
      voice/
    config/
    hooks/
      app-logic/
      gemini-live/
      text-agent/
      useAppLogic.ts
      useGeminiLive.ts
      useTextAgent.ts
    lib/
    types/
  browser-ai-terminal/
    src/
      tools/
      shared/
  public/
  scripts/
  supabase/
  deploy_to_netlify/
  reports/
```

### Recommended second-wave modularization

These are not over 1500 lines, but they should be split next to prevent another oversized file:

```text
src/hooks/gemini-live/
  useGeminiLive.ts
  useGeminiSessionState.ts
  useGeminiHistorySync.ts
  useGeminiTokenBudget.ts
  useGeminiReconnect.ts
  connectGemini.ts
  connectOpenAI.ts
  audio-input.ts
  audio-output.ts
  tool-dispatch.ts
  message-builders.ts
  constants.ts
  utils.ts
  types.ts
```

```text
src/ai-tools/executors/browser/
  browser-manager.ts
  browser-session.ts
  tab-registry.ts
  snapshot-builder.ts
  element-map.ts
  browser-actions.ts
  browser-logger.ts
  types.ts
```

## 5. Refactoring Steps

Follow this sequence to keep functionality exactly the same.

1. Freeze behavior first.
   - Capture current IPC contract names and payload shapes.
   - Add smoke tests around critical handlers: auth, OAuth, filesystem, chat/history, updater, WhatsApp, keyboard automation.

2. Extract shared path and JSON helpers before moving handlers.
   - Create `shared/paths.js` and `shared/json-store.js`.
   - Replace duplicated `fs.existsSync` and `JSON.parse/stringify` blocks with wrappers.

3. Extract security-sensitive infrastructure next.
   - Move path normalization into `security/path-guard.js`.
   - Move command execution into `security/safe-command-runner.js`.
   - Keep existing behavior but add one place for validation and logging.

4. Split IPC handlers by domain, not by file size.
   - First wave: `auth.handlers.js`, `storage.handlers.js`, `system-files.handlers.js`, `skills.handlers.js`.
   - Export `registerXHandlers(deps)` functions from each module.

5. Introduce a small composition root.
   - `electron/main/index.js` should create the dependency container and call each `register...Handlers`.
   - The entry file should only orchestrate, not implement business logic.

6. Extract runtime services.
   - Move OpenAI realtime websocket logic to `realtime/openai-realtime-bridge.js`.
   - Move updater events to `lifecycle/updater-lifecycle.js`.
   - Move wake-word process logic to `lifecycle/wake-word-service.js`.

7. Move window and server bootstrapping out of the handler file.
   - Put `createWindow()` in `bootstrap/window-factory.js`.
   - Put `startProductionServer()` in `bootstrap/production-server.js`.

8. Preserve the preload and renderer contract.
   - Keep IPC channel names unchanged.
   - Keep return shapes unchanged.
   - If you rename internals, keep adapter wrappers so renderer code is unaffected.

9. Refactor in thin slices.
   - Extract one domain.
   - Run smoke tests.
   - Compare returned payloads and logs.
   - Commit.
   - Repeat.

10. Only after `electron/main.js` is stable, continue with the watchlist.
   - Finish the ongoing `useGeminiLive` extraction.
   - De-duplicate the two browser manager implementations into shared browser automation modules.

## 6. File Inventory

Complete relative file list from the scan:

```text
%USERPROFILE%\Desktop\usman_ahmed\customer_data.csv
%USERPROFILE%\Desktop\usman_ahmed\customer_data.txt
AI_CAPABILITIES.md
audio\access_granted.wav
audio\action.wav
audio\alert.wav
audio\apperance_loading.wav
audio\button.wav
audio\hover.wav
audio\hover_button.wav
audio\initialize.wav
audio\loading.wav
audio\mic.wav
audio\trading.wav
audio\websearch.wav
BROWSER_AUTOMATION_IMPLEMENTATION.md
browser-ai-terminal\package.json
browser-ai-terminal\package-lock.json
browser-ai-terminal\src\agent.ts
browser-ai-terminal\src\index.ts
browser-ai-terminal\src\prompts.ts
browser-ai-terminal\src\tools\browser-manager.ts
browser-ai-terminal\src\tools\definitions.ts
browser-ai-terminal\src\tools\executor.ts
browser-ai-terminal\tsconfig.json
config_bak_C.dat
deploy_to_netlify\admin\index.html
deploy_to_netlify\netlify.toml
deploy_to_netlify\netlify\functions\admin-api.js
deploy_to_netlify\netlify\functions\ai-proxy.js
deploy_to_netlify\netlify\functions\subscribe.js
deploy_to_netlify\netlify\functions\text-sync.js
deploy_to_netlify\netlify\functions\voice-sync.js
deploy_to_netlify\netlify\functions\voice-token.js
deploy_to_netlify\package.json
dev-app-update.yml
document_D4.txt
Documents\1
Documents\Stonic_Notes\MindMap_Time_Connection.md
electron\config.js
electron\main.js
electron\preload.js
electron\pwa\app.js
electron\pwa\icon-192.png
electron\pwa\icon-512.png
electron\pwa\index.html
electron\pwa\logo.png
electron\pwa\manifest.json
electron\pwa\style.css
electron\pwa\sw.js
electron\services\auth-service.js
electron\services\browser-manager.js
electron\services\desktop-manager.js
electron\services\remote-access.js
electron\services\whatsapp-manager.js
electron-builder.json.bak
electron-builder.yml
file_G7.txt
G[Implementation
index.html
list_models.py
netlify.toml
openclaw.txt
package.json
package-lock.json
postcss.config.js
public\admin\index.html
public\audio\access_granted.wav
public\audio\action.wav
public\audio\alert.wav
public\audio\apperance_loading.wav
public\audio\button.wav
public\audio\hover.wav
public\audio\hover_button.wav
public\audio\initialize.wav
public\audio\loading.wav
public\audio\logo.ico
public\audio\mic.wav
public\audio\trading.wav
public\audio\websearch.wav
public\audio-processor-worklet.js
public\logo.png
random_junk_1.txt
README.md
reports\project-structure-audit.md
screenshot\logs.txt
screenshot\reseerch.txt
scripts\download-browser.js
scripts\generate-keys.js
scripts\replace-connect.js
src\ai-tools\assistant-tools.ts
src\ai-tools\automation-tools.ts
src\ai-tools\browser-tools.ts
src\ai-tools\clipboard-tools.ts
src\ai-tools\communication-tools.ts
src\ai-tools\dashboard-tools.ts
src\ai-tools\desktop-tools.ts
src\ai-tools\dispatcher.ts
src\ai-tools\executors\assistant-executor.ts
src\ai-tools\executors\automation-executor.ts
src\ai-tools\executors\browser-executor.ts
src\ai-tools\executors\clipboard-executor.ts
src\ai-tools\executors\communication-executor.ts
src\ai-tools\executors\dashboard-executor.ts
src\ai-tools\executors\delegation-executor.ts
src\ai-tools\executors\desktop-executor.ts
src\ai-tools\executors\executor.ts
src\ai-tools\executors\file-executor.ts
src\ai-tools\executors\manager.ts
src\ai-tools\executors\media-executor.ts
src\ai-tools\executors\system-executor.ts
src\ai-tools\executors\visual-executor.ts
src\ai-tools\file-tools.ts
src\ai-tools\index.ts
src\ai-tools\media-tools.ts
src\ai-tools\system-tools.ts
src\ai-tools\types.ts
src\ai-tools\visual-tools.ts
src\App.tsx
src\App_fix_destructure.txt
src\components\AuthGate.tsx
src\components\DotGlobe.tsx
src\components\layout\CenterPanel.tsx
src\components\layout\MainLayout.tsx
src\components\layout\RightPanel.tsx
src\components\LicenseGate.tsx
src\components\LogTerminal.tsx
src\components\modals\AccountLockOverlay.tsx
src\components\modals\ContactsModal.tsx
src\components\modals\DashboardSettingsModal.tsx
src\components\modals\HistoryModal.tsx
src\components\modals\LimitReachedModal.tsx
src\components\modals\ManageSubscriptionModal.tsx
src\components\modals\MemoryModal.tsx
src\components\modals\SecretKeyModal.tsx
src\components\modals\SettingsModal.tsx
src\components\modals\UserProfileModal.tsx
src\components\modules\ActionBlock.tsx
src\components\modules\AgentActionDetails.tsx
src\components\modules\AIGlobePortal.tsx
src\components\modules\CenterSettings.tsx
src\components\modules\ChatMessageSteps.tsx
src\components\modules\FolderExplorer.tsx
src\components\modules\LoadingScreen.tsx
src\components\modules\MarkdownWorkspace.tsx
src\components\modules\NotesSection.tsx
src\components\modules\SidebarLeft.tsx
src\components\modules\SidebarRight.tsx
src\components\modules\sidebar-right\ChatContextBar.tsx
src\components\modules\sidebar-right\ChatInputBox.tsx
src\components\modules\sidebar-right\ChatMessageList.tsx
src\components\modules\SidebarRightHistory.tsx
src\components\modules\StatusChip.tsx
src\components\modules\SystemConnections.tsx
src\components\modules\SystemControls.tsx
src\components\modules\TasksSection.tsx
src\components\modules\ThinkingBlock.tsx
src\components\modules\UpdateNotification.tsx
src\components\modules\VisualHub.tsx
src\components\modules\YouTubePlayer.tsx
src\components\ParticleSphere.tsx
src\components\SkillsManager.tsx
src\components\SubscriptionScreen.tsx
src\components\TodayHeadlines.tsx
src\components\Transcript.tsx
src\components\ui\HolographicCard.tsx
src\components\ui\NeonButton.tsx
src\components\UserMenu.tsx
src\components\voice\AICore.tsx
src\components\voice\TranscriptTerminal.tsx
src\components\VoiceOrb.tsx
src\config\gemini-config.ts
src\config\models-config.ts
src\hooks\app-logic\useMemoryVault.ts
src\hooks\app-logic\useModelManager.ts
src\hooks\gemini-live\connectGemini.ts
src\hooks\gemini-live\connectOpenAI.ts
src\hooks\gemini-live\connectTypes.ts
src\hooks\gemini-live\constants.ts
src\hooks\gemini-live\utils.ts
src\hooks\text-agent\types.ts
src\hooks\text-agent\utils.ts
src\hooks\useAppLogic.ts
src\hooks\useAudio.ts
src\hooks\useGeminiLive.ts
src\hooks\useSecurityGuard.ts
src\hooks\useTextAgent.ts
src\hooks\useZoom.ts
src\index.css
src\lib\agent-utils.ts
src\lib\audio-helpers.ts
src\lib\audio-player.ts
src\lib\audio-utils.ts
src\lib\dashboard.ts
src\lib\genai.ts
src\lib\token-utils.ts
src\main.tsx
src\types.ts
src\types\gemini-live.ts
src\vite-env.d.ts
stt_test.py
supabase\config.toml
supabase\functions\openai-proxy\deno.json
supabase\functions\openai-proxy\index.ts
supabase\setup_subscription.sql
t.py
tailwind.config.js
test_simple.py
test_simple.spec
test-tools.ts
tsconfig.json
tsconfig.node.json
vite.config.ts
wake_word_bg.py
```
