# Rebrand Plan: Stonic AI → Cortexa

> **Branch:** `rebrand/cortexa`  
> **Baseline:** `git status -s` clean except untracked `PROJECT_OVERVIEW_A_TO_Z.md` (created prior to Phase 0); `npx.cmd tsc --noEmit` exited with code `0` (zero errors).  
> **Total Included Scope Matches:** **202 content matches across 46 files** + **2 file/folder name matches** (`electron\main\bootstrap\stonic-bootstrap.js`, `Documents\Stonic_Notes`).  
> **Secondary Subproject Matches (Excluded pending user confirmation):** **11 content matches across 2 files** (`browser-ai-terminal\src\index.ts` [1], `Browser_agent\openclaw-extracted\README.md` [10]).

---

## 1. Required System Determinations

### (a) `userData` Directory (Current vs. New)
- **Current `userData` on this machine:** `C:\Users\ZM COMPUTERS\AppData\Roaming\stonic_dsktp` (verified present on disk; derived from `package.json` `"name": "stonic_dsktp"`).
- **Documents Data Folder on this machine:** `C:\Users\ZM COMPUTERS\Documents\Stonic Data` (verified present on disk; `Stonic_Vault` does not currently exist on disk).
- **New `userData` Directory:** `C:\Users\ZM COMPUTERS\AppData\Roaming\Cortexa`
  - Note: Without `app.setName('Cortexa')`, dev mode (`package.json` `name: "cortexa"`) would use `...\Roaming\cortexa` while packaged builds (`productName: Cortexa`) would use `...\Roaming\Cortexa`. Calling `app.setName('Cortexa')` early in `electron/main.js` unifies both dev and packaged builds to `C:\Users\ZM COMPUTERS\AppData\Roaming\Cortexa`.
- **Recommendation for Phase 2:** Implement `electron/main/bootstrap/migrate-legacy-data.js` (called at the very top of `electron/main.js` before any module reads `userData`) to copy `stonic_dsktp` → `Cortexa` when `Cortexa` does not exist or has no `migrated.json` marker, leaving `stonic_dsktp` untouched. This is cleaner than pinning `userData` to `stonic_dsktp` forever, while guaranteeing zero data loss and idempotency.

### (b) Auto-Updater Status
- **No active auto-updater exists.** Neither `electron-updater` nor `autoUpdater` is in `package.json` or `electron/main.js`.
- Only two remnants exist:
  1. `dev-app-update.yml` (`url: "https://stonicaifiles.blob.core.windows.net/releases"`).
  2. `electron/preload.js` line 5: `onUpdateLog: (callback) => ipcRenderer.on('update-log', ...)` (no sender in `main.js`).

### (c) `appId` & In-Place Upgrades
- `electron-builder.yml` currently sets `appId: com.stonic.dsktp`.
- **Changing `appId`** changes the NSIS Windows registry uninstall key and app identity, which **breaks in-place upgrades** over an existing Stonic AI installation (creating a second side-by-side entry in Apps & Features).
- **Recommendation:** **Keep `appId: com.stonic.dsktp` unchanged** so NSIS upgrades existing installations in place, while updating `productName: Cortexa`, `artifactName: ${productName}-Setup-${version}.${ext}`, and `shortcutName: Cortexa`.

---

## 2. Tiered Inventory of All Matches

### Tier 1 — User-Visible Text, Windows, PWA, Admin, Installer (45 matches across 21 files)
| File | Count | Summary of Matches |
| --- | ---: | --- |
| `index.html` | 1 | `<title>Stonic Desktop</title>` |
| `run.bat` | 2 | Echo messages (`Starting Stonic AI Desktop App...`, `Stonic AI exited with an error.`) |
| `electron-builder.yml` | 2 | `productName: Stonic AI`, `shortcutName: Stonic AI` (NSIS) |
| `src/components/layout/Navbar.tsx` | 2 | `alt="Stonic AI"`, navbar brand text `Stonic AI` |
| `src/components/layout/LeftSidebar.tsx` | 1 | `"Ask Stonic to search for latest news..."` |
| `src/components/layout/RadarMap.tsx` | 1 | `Stonic Browser` |
| `src/components/LogTerminal.tsx` | 3 | `STONIC SYSTEM` header & log styling match |
| `src/components/SkillsManager.tsx` | 1 | Default author fallback `'Stonic AI'` |
| `src/components/modals/ContactsModal.tsx` | 1 | `Stonic Contacts` |
| `src/components/modals/HistoryModal.tsx` | 1 | Role label `'STONIC'` |
| `src/components/modals/MemoryModal.tsx` | 2 | Placeholder & empty-state text referencing `Stonic` |
| `src/components/modals/SecretKeyModal.tsx` | 1 | `Secure Environment • Stonic OS` |
| `src/components/modals/UserProfileModal.tsx` | 1 | `"Tell Stonic more about yourself..."` |
| `src/components/modules/LoadingScreen.tsx` | 3 | `alt="Stonic Logo"`, `data-text="STONIC"`, `STONIC` |
| `src/components/modules/YouTubePlayer.tsx` | 1 | `Stonic Neural Player` |
| `src/components/modules/sidebar-right/ChatMessageList.tsx` | 1 | `Stonic AI` assistant badge |
| `electron/main/ipc/skills-handlers.js` | 1 | Default skill author `'Stonic AI'` |
| `electron/main/ipc/system-handlers.js` | 2 | Default notification title `'Stonic AI'`, screenshot filename `stonic_ai_*.png` |
| `electron/pwa/index.html` | 5 | `<title>Stonic Remote</title>`, `Stonic Intelligence`, `Stonic OS`, `Stonic is analyzing...` |
| `electron/pwa/app.js` | 4 | UI labels (`Stonic is analyzing...`, `'Stonic'` message label) |
| `electron/pwa/manifest.json` | 3 | `"name": "Stonic Remote"`, `"short_name": "Stonic"`, `"description"` |
| `electron/pwa/sw.js` | 1 | `CACHE_NAME = 'stonic-remote-v1'` (bump to `'cortexa-remote-v1'`) |
| `public/admin/index.html` | 3 | `<title>Stonic Admin — Control Center</title>`, `Stonic Access`, `value="stonic-admin-123"` |
| `electron/services/whatsapp-manager.js` | 1 | `BOT_SIGNATURE = '[STONIC_AI_BOT]'` |
| `stt_test.py` | 1 | `--- Stonic AI STT Test ---` |

*(Note: `src/ai-tools/` tool descriptions and `electron/skills/core/browser-file-upload/SKILL.md` were scanned and have 0 `stonic` matches.)*

### Tier 2 — AI Identity, System Prompts, Bootstrap Templates, Wake-Word (19 matches across 7 files)
| File | Count | Summary of Matches |
| --- | ---: | --- |
| `src/config/gemini-config.ts` | 1 | `You are STONIC Worker - a task executor for the STONIC AI system.` |
| `src/config/voice-assistant-prompts.ts` | 1 | `You are STONIC — a real character, not AI.` (+ add legacy `"formerly Stonic"` alias line) |
| `src/lib/dashboard.ts` | 1 | `You are a specialized dashboard assistant for "Stonic AI".` |
| `src/ai-tools/executors/orchestration-executor.ts` | 4 | Default `USER.md` & `MEMORY.md` fallback strings (`*Stonic learns...`, `# Stonic Long-Term Memory`) |
| `electron/main/bootstrap/stonic-bootstrap.js` | 4 (text) | Default `USER.md` and `MEMORY.md` template contents |
| `wake_word_bg.py` | 8 | Docstring, `WAKE_WORD_VARIANTS`, `listen_for_stonic()`, `STONIC Engine Active` |

**Wake-Word Note:** `@picovoice/porcupine-node` and `@picovoice/pvrecorder-node` are listed in `package.json` but **not used anywhere** in `src/` or `electron/`. Wake-word detection runs solely via `wake_word_bg.py` (`speech_recognition` + Google Web Speech API). Updating `wake_word_bg.py` with `"cortexa"`, `"kortexa"`, `"cortex a"`, `"cortexah"` (plus keeping `"stonic"` as optional legacy fallback if desired) handles voice wake-word without any `.ppn` retraining needed unless Porcupine is wired up later.

### Tier 3 — On-Disk Paths, System Identifiers, Package & Storage Keys (45 matches across 13 files + 1 folder)
| File / Folder | Count | Summary of Matches |
| --- | ---: | --- |
| `package.json` | 2 | `"name": "stonic_dsktp"`, `"description": "Stonic AI - Your advanced desktop assistant."` |
| `electron-builder.yml` | 1 | `appId: com.stonic.dsktp` (keep for in-place upgrade) |
| `dev-app-update.yml` | 1 | `url: "https://stonicaifiles.blob.core.windows.net/releases"` |
| `.gitignore` | 1 | `Stonic_dsktp.zip` |
| `electron/main.js` | 10 | `Documents/Stonic_Vault`, `Documents/Stonic Data`, `.stonic/` comment |
| `electron/main/bootstrap/stonic-bootstrap.js` | 6 | `Stonic Data`, `.stonic` directory paths |
| `electron/main/ipc/skills-handlers.js` | 1 | `Documents/Stonic Data/skills/custom` |
| `electron/main/ipc/system-handlers.js` | 11 | `Documents/Stonic Data` path resolution, `HTTP-Referer: https://stonic.ai`, `X-Title: Stonic AI` |
| `electron/main/shared/paths.js` | 1 | `Documents/Stonic_Vault` |
| `electron/pwa/app.js` | 1 | `localStorage` key `'stonic_token'` (read-old-write-new) |
| `src/hooks/useAppLogic.ts` | 1 | `ACTIVE_CHAT_STORAGE_KEY = 'stonic_active_chat_id'` (read-old-write-new) |
| `src/hooks/app-logic/useModelManager.ts` | 2 | `stonic_main_assistant_model`, `stonic_child_agent_model` (read-old-write-new) |
| `electron/services/whatsapp-manager.js` | 3 | `clientId: 'stonic-desktop-client'`, `session-stonic-desktop-client` (keep or migrate session dir so QR scan is preserved) |
| `scripts/generate-keys.js` | 2 | `STONIC-XXXX-XXXX` key prefix |
| `Documents/Stonic_Notes` (folder) | 1 (name) | Folder name (`Documents/Cortexa_Notes`) |

*(Note: `SecretKeyModal.tsx` validates Gemini API keys starting with `AIza` — no `STONIC-` license check exists in `src/`.)*

### Tier 4 — Internal Code Identifiers, IPC Channels, Logs, Docs (93 matches across 21 files + 1 filename)
| File | Count | Summary of Matches |
| --- | ---: | --- |
| `electron/main/bootstrap/stonic-bootstrap.js` | 1 (name) + 9 (id) | Rename file to `cortexa-bootstrap.js`; `ensureStonicDirectories`, `getStonicBootstrapDir`, `getStonicMemoryDir` |
| `electron/main.js` | 11 | `open-stonic-neural-browser`, `sync-stonic-neural-browser`, `get-stonic-data-path`, helper wrappers |
| `electron/services/browser-manager.js` | 7 | `this.stonicWin`, `open-stonic-neural-browser`, `sync-stonic-neural-browser` |
| `electron/main/ipc/system-handlers.js` | 5 | `child.__stonicCancelled` |
| `electron/pwa/app.js` | 2 | `class StonicRemoteApp` |
| `src/components/modals/SettingsModal.tsx` | 1 | CustomEvent `'stonic-settings-updated'` |
| `src/hooks/useAppLogic.ts` | 2 | Event listener `'stonic-settings-updated'` |
| `src/hooks/executeDelegation.ts` | 1 | `responseData?._stonic?.usage` |
| `src/hooks/useTextAgent.ts` | 2 | `.stonic/` comment, `responseData?._stonic?.usage` |
| `src/hooks/useGeminiLive.ts` | 13 | `[STONIC-MEMORY]`, `[STONIC-DEBUG]`, `[STONIC-BACKGROUND]`, `[STONIC-SESSION]`, `[STONIC-VOICE]` logs & comments |
| `src/hooks/gemini-live/connectGemini.ts` | 3 | `Stonic Live` log strings, `[STONIC-CRITICAL]` |
| Documentation (`AI_CAPABILITIES.md` [6], `BROWSER_AUTOMATION_IMPLEMENTATION.md` [3], `GEMINI_NATIVE_AUDIO_RESEARCH.md` [11], `README.md` [2], `reports/project-structure-audit.md` [2], `PROJECT_OVERVIEW_A_TO_Z.md` [15]) | 39 | Project documentation references |

### Secondary Subprojects (Excluded Pending Confirmation)
- `browser-ai-terminal/src/index.ts` (1 match)
- `Browser_agent/openclaw-extracted/README.md` (10 matches — reference documentation)

---

## 3. Blocking Questions (Max 3)
1. **Secondary Subprojects:** `browser-ai-terminal/src/index.ts` (1 match) and `Browser_agent/openclaw-extracted/README.md` (10 matches) are outside the main app. **Recommendation:** Leave `Browser_agent/openclaw-extracted/` untouched (external reference) and optionally update `browser-ai-terminal/src/index.ts` only if you still use it.
2. **Legacy Wake-Word Alias in `wake_word_bg.py`:** Should `wake_word_bg.py` listen **only** for `"Cortexa"` (+ phonetic variants) or keep `"stonic"` as a fallback trigger during transition? **Recommendation:** Listen for `"cortexa"` (+ variants `"kortexa"`, `"cortex a"`, `"cortexah"`) **and** keep `"stonic"` as a fallback for now unless you want `"stonic"` completely disabled.
3. **WhatsApp Session Continuity:** `whatsapp-manager.js` uses `clientId: 'stonic-desktop-client'`. **Recommendation:** Keep `clientId: 'stonic-desktop-client'` internally (or copy `session-stonic-desktop-client` if renaming) so your existing WhatsApp login survives with zero QR re-scan.
