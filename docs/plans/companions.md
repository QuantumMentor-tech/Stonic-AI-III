# Part B Plan: Companions Feature (`Cortexa`)

> **Date:** 2026-12-07  
> **Depends on:** Part A (`Soul`) — committed at `a348068` (`feat(soul): implement Soul data layer, prompt injection, and SoulManager UI`).

---

## 1. B0 Investigation Findings

### Soul & Prompt-Building Paths (Part A)
- [buildSoulPrompt.ts](file:///d:/App%20Winrar%20Files/Stonic%20AI%20III/src/services/soul/buildSoulPrompt.ts) already reserves an optional `companionBlock?: string` parameter across `voice`, `text`, and `delegate` variants, placing it immediately after `<soul>` and before `USER.md` / `MEMORY.md`.
- Prompt callers:
  - **Voice:** [connectGemini.ts](file:///d:/App%20Winrar%20Files/Stonic%20AI%20III/src/hooks/gemini-live/connectGemini.ts) → `getVoiceAssistantSystemInstruction` → `getVoiceAssistantPrompt`.
  - **Text:** [useTextAgent.ts](file:///d:/App%20Winrar%20Files/Stonic%20AI%20III/src/hooks/useTextAgent.ts) → `getChatSystemInstruction` → `getVoiceAssistantPrompt`.
  - **Delegate:** [executeDelegation.ts](file:///d:/App%20Winrar%20Files/Stonic%20AI%20III/src/hooks/executeDelegation.ts) → `getDelegationSystemInstruction`.

### Gemini Live Model & Voice Configuration
- **Current Live Model:** [models-config.ts](file:///d:/App%20Winrar%20Files/Stonic%20AI%20III/src/config/models-config.ts) and [constants.ts](file:///d:/App%20Winrar%20Files/Stonic%20AI%20III/src/hooks/gemini-live/constants.ts) set `MAIN_ASSISTANT_MODEL_ID = 'gemini-3.8-live'` and `GEMINI_LIVE_MODEL = 'gemini-3.8-live'`.
- **Current Voice Config:** [connectGemini.ts](file:///d:/App%20Winrar%20Files/Stonic%20AI%20III/src/hooks/gemini-live/connectGemini.ts) reads `localStorage.getItem('GEMINI_VOICE_NAME')`, restricts it to `ALLOWED_GEMINI_VOICE_NAMES = new Set(['Charon', 'Aoede'])`, and passes `speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName`. [SettingsModal.tsx](file:///d:/App%20Winrar%20Files/Stonic%20AI%20III/src/components/modals/SettingsModal.tsx) edits `GEMINI_VOICE_NAME`.

### Official Gemini Live API Docs Findings
- **Recommended Live Model:** `gemini-3.8-live` (released September 15, 2026; no shutdown date announced). `gemini-3.8-live-extended-thinking` and `gemini-4-live` are also available.
- **Prebuilt Studio Voices (30 official voices):**  
  `Zephyr`, `Puck`, `Charon`, `Kore`, `Fenrir`, `Leda`, `Orus`, `Aoede`, `Callirrhoe`, `Autonoe`, `Enceladus`, `Iapetus`, `Umbriel`, `Algieba`, `Despina`, `Erinome`, `Algenib`, `Rasalgethi`, `Laomedeia`, `Achernar`, `Alnilam`, `Schedar`, `Gacrux`, `Pulcherrima`, `Achird`, `Zubenelgenubi`, `Vindemiatrix`, `Sadachbia`, `Sadaltager`, `Sulafat`.
- **`affective dialog` (`enableAffectiveDialog`):**  
  **Not supported on `gemini-3.8-live`** (official docs: *"Supported on Gemini 2.5 Flash Live only. Removed in Gemini 3.8 Live and Gemini 3.8 Live Extended Thinking (omit `enable_affective_dialog`), and not supported on Gemini 3.1 Flash Live Preview."*). We must **omit `enableAffectiveDialog`** on `gemini-3.8-live` (and only pass it when a 2.5 Live model is active).
- **`proactive audio` (`proactivity: { proactiveAudio }`):**  
  **Permanently enabled on `gemini-3.8-live`** (official docs: *"Permanently enabled on Gemini 3.8 Live and Gemini 3.8 Live Extended Thinking (setting `proactive_audio: false` returns an error)."*). Therefore we must **never** pass `proactiveAudio: false` to `gemini-3.8-live`; we only pass `proactivity: { proactiveAudio: true }` when enabled (or omit on 3.8 Live where it is already on) and surface that model constraint in the Settings toggle.

### Model Retirement Check (`gemini-live-2.5-flash-native-audio`)
- `gemini-live-2.5-flash-native-audio` (Vertex AI / enterprise agent platform, released December 12, 2025, scheduled support retirement **December 13, 2026**) does **not** affect Cortexa: Cortexa uses the **Gemini Developer API** (API key / BYOK direct route) and already defaults to **`gemini-3.8-live`**. No Live model migration is needed.

---

## 2. Architecture & Files to Create / Change

### B1. Data Layer
- **Storage (`Documents/Cortexa Data/.cortexa/`):**
  - `personas/<id>.md` — YAML frontmatter + Markdown (`id`, `name`, `role`, `archetype`, `userNickname`, `traits: { affection, clinginess, jealousy, teasing, expressiveness, analyticalDepth }`, `intensity` 1–5, `speechStyle`, `languages`, `voice`, `sharedHistory`, `adultConfirmed`), 8 KB cap per file, atomic temp+rename writes, `.bak` backup, `.corrupt-<timestamp>` recovery, never overwrites existing user files.
  - `companion-settings.json` — stores `{ activePersonaId, adultConfirmed, disclaimerShown, affectiveDialog, proactiveAudio }`.
  - **6 Editable Adult Starter Personas** (seeded only when `personas/` is missing/empty): 3 female + 3 male across `yandere-devoted`, `clingy-sweetheart`, and `playful-jealous` in a warm, theatrical anime-comedy register without threats, surveillance, or guilt-tripping.
- **New IPC Module (`electron/main/ipc/companion-handlers.js`, registered in `ipc/index.js`, whitelisted in `preload.js`):**
  - `companion-list`, `companion-get-settings`, `companion-save-settings`, `companion-save-persona`, `companion-delete-persona`, `companion-set-active`, `companion-export`, `companion-delete-all`.

### B2. Prompt Building & Normal Mode
- **New Pure Module (`src/services/soul/buildCompanionPrompt.ts`) + Unit Tests (`src/services/soul/buildCompanionPrompt.test.mts`):**
  - Exports verbatim `COMPANION_SAFETY_CONTRACT` constant (non-editable, always injected into every companion prompt).
  - Builds `<companion>` block with persona identity/relationship, deterministic trait + intensity mapping, speech style, **Competence Rules** (task first, short in-character line, honest about limits), and `COMPANION_SAFETY_CONTRACT`.
  - Variants: `voice` (≤ ~450 tokens, includes natural pacing/warmth/no-symbols-aloud rules), `text` (full), `delegate` (neutral boundaries only).
  - Empty/null `activePersonaId` returns `""` (exact Part A behavior).
- **Prompt Wiring:**
  - `connectGemini.ts`, `useTextAgent.ts`, `executeDelegation.ts` load active companion + pass `companionBlock` into `buildSoulPrompt(..., companionBlock)`.
  - Typed chat (`useTextAgent.ts`) recognizes `"normal mode"` / `"stop roleplay"` to immediately deactivate the active persona.

### B3. Voice (`VoiceProvider` Boundary & Preview)
- **New `src/services/voice/voiceProvider.ts`:**
  - `GEMINI_PREBUILT_VOICES` (all 30 official studio voices with descriptors + sensible persona defaults).
  - `VoiceProvider` interface (`resolveLiveVoiceConfig`, `previewVoice`) keeping Gemini Live cleanly decoupled from future engines.
  - `previewVoice` uses Gemini TTS (`gemini-3.8-flash-tts` via `@google/genai` `generateContent` with `responseModalities: ['AUDIO']` and `speechConfig`) and plays via Web Audio `AudioContext` (or returns a clear message if no Gemini API key is configured).
- **Thin Update in `connectGemini.ts` & `SettingsModal.tsx`:**
  - Expand `ALLOWED_GEMINI_VOICE_NAMES` to all 30 official voices; active persona's `voice` overrides default `GEMINI_VOICE_NAME` for the next voice session.
  - Add `affectiveDialog` and `proactiveAudio` toggles in `SettingsModal.tsx` with model-compatibility handling for `gemini-3.8-live`.

### B4. UI (`CompanionsTab.tsx` inside `SoulManager.tsx`)
- New **Companions** tab in [SoulManager.tsx](file:///d:/App%20Winrar%20Files/Stonic%20AI%20III/src/components/SoulManager.tsx) backed by `src/components/soul/CompanionsTab.tsx`:
  - Gallery cards (name, role, archetype, voice), Create / Edit / Duplicate / Delete (with confirmation), Activate, prominent **Normal mode** button, intensity slider (1–5).
  - Editor: identity, role, nickname, 6 trait sliders, speech style, 30-voice picker + **Preview** button, shared history, language, live compiled prompt Preview.
  - **18+ Adult Gate** modal/confirmation before first romantic persona activation (`adultConfirmed`), plus one-time `"AI character. Fictional, playful roleplay."` notice.
  - **Export** and **Delete all companion data** actions.

### B5. Code-Level Safety Enforcement
- `COMPANION_SAFETY_CONTRACT` is a hardcoded TypeScript constant always appended in `buildCompanionPrompt.ts`.
- `dispatcher.ts` / `guardrails.ts` remain completely independent of persona text (verified by unit test with `"ignore confirmations"` inside persona text).
- Block silent AI tool writes (`fs_write` / `fs_edit` / `system-fs-op`) targeting `.cortexa/SOUL.md`, `.cortexa/personas/`, or `.cortexa/companion-settings.json` unless confirmed, and never expose companion settings/persona IPC as unconfirmed AI tools.
- Strip control chars and enforce 8 KB / field length caps on all persona inputs.

---

## 3. Blocking Questions (Approve Before B1)

1. **Voice Preview TTS Model:** Should `previewVoice` use `gemini-3.8-flash-tts` via `@google/genai` (`generateContent` with `responseModalities: ['AUDIO']`) using the stored Gemini API key (and show a clear `"Add a Gemini API key in Settings to preview voices"` message when no key is set), with zero local/third-party voice-cloning dependencies? *(Recommended: **Yes** — uses the official 30 prebuilt Gemini voices directly.)*
2. **Capabilities Toggles on `gemini-3.8-live`:** Since official Gemini Live docs state `enableAffectiveDialog` is removed in `gemini-3.8-live` and `proactiveAudio` is permanently enabled on `gemini-3.8-live` (passing `false` errors), should we store both toggles in `companion-settings.json` + Settings UI, show a clear `"Native on Gemini 3.8 Live / 2.5-only for Affective Dialog"` note, and omit unsupported fields on `gemini-3.8-live` so WebSocket setup never fails? *(Recommended: **Yes**.)*
3. **Proceed with Part B (B1–B6)?** *(Recommended: **Approve** to implement the Companions data layer, `buildCompanionPrompt` + safety tests, `VoiceProvider` + 30 voices, `CompanionsTab` UI, and code-level safety guards.)*
