# Cleanup Quarantine Manifest (`2026-12-07`)

All items below were moved (not deleted) during `chore/cleanup-unused` from `pre-cleanup` (`19580f8`).

## Category A — Generated / Cache / Debug Logs
- `screenshot/` (5 `.txt` debug logs, ~0.05 MB) — Old debug text files with 0 code references.
- `.electron-staging/` (~1,025.64 MB, untracked/ignored) — Old `openclaw-runtime` staging & `.npm-cache` with 0 references.

## Category B — Unreferenced Source & Duplicate Assets
- `audio/` (~3.08 MB) — Root duplicate of `public/audio/*.wav` (`useAudio.ts` serves from `public/audio/` via Vite `dist/audio/`).
- `stt_test.py` (~1.2 KB) — Manual STT test script with 0 runtime spawns.
- `src/ai-tools/executors/manager.ts` (~38 KB) — Unused legacy browser manager (`browser-executor.ts` routes via Electron IPC).
- Unused `src/components/**` (25 files, ~114 KB): `dashboard/{SubAgentsPanelNew,VisualHubPanel}.tsx`, `layout/MainLayout.tsx`, `modals/{ContactsModal,SecretKeyModal}.tsx`, `modules/{BackgroundAgentsIndicator,FolderExplorer,MarkdownWorkspace,SidebarLeft,SystemConnections,SystemControls,TasksSection}.tsx`, `modules/settings/{ApiKeysSection,GeneralSection,SettingsUIComponents}.tsx`, `{ParticleSphere,TodayHeadlines,Transcript,VoiceOrb}.tsx`, `ui/{HolographicCard,NeonButton}.tsx`, `voice/{AICore,TranscriptTerminal}.tsx`.
- Unused `src/lib/**` (3 files, ~10 KB): `audio-player.ts`, `audio-utils.ts`, `dashboard.ts`.

## Category C — Legacy Snapshot
- `older versionn/` (~0.32 MB) — Archived legacy `src/` snapshot with 0 references.

## How to Restore a Single Item
```powershell
git mv ".cleanup-quarantine/2026-12-07/<path>" "<path>"
```
Or restore everything:
```powershell
git reset --hard pre-cleanup
```
