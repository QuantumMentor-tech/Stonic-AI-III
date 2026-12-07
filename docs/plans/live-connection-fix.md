# Diagnosis & Fix Plan: Gemini Live Connection Failure & Model Slots

> **Date:** 2026-12-07  
> **Codebase:** Cortexa (`cortexa`, `v1.0.17`)  
> **Key Status:** Valid stored key verified in `AppData\Roaming\Cortexa\secret_key.json` (key never logged or printed).

---

## 1. Confirmed Root Causes (Phase 0 Evidence)

### Root Cause 1 (Primary): Microphone Hard-Gate Before Live Connection + Swallowed Setup Errors
1. In `src/hooks/gemini-live/connectGemini.ts` (line 121):
   ```ts
   const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
   ```
   `connectGemini` calls `getUserMedia({ audio: true })` **before** calling `ai.live.connect(...)`. On a PC with no microphone connected (or denied mic permission), this throws `NotFoundError` / `NotAllowedError` before any WebSocket is opened.
2. In `src/hooks/useGeminiLive.ts` (lines 867–877):
   - The `catch (err)` block logs to `console.error` only (**never** calls `addLog`), and calls `handleAutoReconnect()` **with no `err` argument** (`reason = undefined`).
   - `handleAutoReconnect(undefined)` sees `errorMsg = ''`, `isFatal = false`, retries 3 times at 1.5s intervals (each failing identically at `getUserMedia` with no log entry), and finally emits:
     `"Session reached max auto-reconnects (3/3). Please restart manually to continue."`
3. In `src/hooks/useAppLogic.ts` (lines 526–548, `handleManualChatSend`):
   - Typed chat routes through the Live session by calling `connect()`. Because `connect()` fails on `getUserMedia`, **typed chat also gets no reply** when no mic is attached.

### Root Cause 2: Hardcoded Model ID & Outdated Curated List
- `connectGemini.ts` (lines 95 & 208) uses hardcoded `GEMINI_LIVE_MODEL` (`'gemini-3.1-flash-live-preview'`) instead of `mainAssistantModelRef.current`, ignoring Settings Model Slots.
- `src/config/models-config.ts` hardcodes only 2 outdated preview models (`gemini-3.1-flash-live-preview` and `gemini-3-flash-preview`), and `SettingsModal.tsx` has no live Models API fetch or Refresh button.

### Root Cause 3: Smoke Test (`scripts/live-smoke-test.mjs`) Results
- **Models API (`v1beta/models`):** Returned **67 models**.
  - **Working `bidiGenerateContent` Live models:** `gemini-4-live` (replied `"[audio chunk received]Hello! How can I help you today?"`), `gemini-3.8-live` (replied), `gemini-3.1-flash-live-preview` (replied), `gemini-2.5-flash-native-audio-latest`, `gemini-2.5-flash-native-audio-preview-09-2025`, `gemini-2.5-flash-native-audio-preview-12-2025`.
  - **Non-conversational / incompatible `bidiGenerateContent` models (closed `1007` or timed out):**
    - `gemini-3.8-live-extended-thinking`: `code=1007`, `"Thinking level must be specified for this model."`
    - `gemini-3.5-transcribe-live`, `gemini-robotics-er-2-streaming-preview`: `code=1007`, `"The requested combination of response modalities (AUDIO) is not supported by the model."`
    - `gemini-3.5-live-translate-preview`, `gemini-4-live-translate`: timed out waiting for reply on `"hello"`.
- **Official Docs Check (`deprecations.md` & model guides):**
  - `gemini-3.8-live` is the GA recommended replacement for `gemini-3.1-flash-live-preview` (and `gemini-4-live` is also live on this key).
  - `gemini-3-flash-preview` is superseded by `gemini-3.5-flash` / `gemini-3.6-flash` / `gemini-3.7-flash` / `gemini-3.8-flash`.

### Setup Message Comparison (`connectGemini.ts` lines 160–226)
Fields sent in `ai.live.connect({ model, config })`:
- Always sent: `responseModalities: [Modality.AUDIO]`, `mediaResolution`, `speechConfig`, `realtimeInputConfig`, `tools`, `systemInstruction`.
- Sent when `!safeSetupMode`: `thinkingConfig` (`includeThoughts: true`, `thinkingLevel: LOW | MINIMAL`), `contextWindowCompression`, `outputAudioTranscription: {}`, `inputAudioTranscription: {}`, `sessionResumption: { handle }` (when resuming).
- Note: `connectGemini.ts` already has a 1-time `safeSetupMode` fallback if setup is rejected with `invalid argument` / `bad request`, **but** `onError`/`onClose` only check `/invalid argument|bad request/i` (missing `1007` / `unsupported` / `not found`).

---

## 2. Planned Changes (Phases 1–3)

### New Modules (Minimal Diffs in Existing Files)
1. **`src/lib/live-error-classifier.ts`:** Classifies connection/WebSocket/mic errors into plain-language categories (`invalid_key`, `quota_billing`, `model_not_found`, `unsupported_config`, `network_blocked`, `mic_missing`, `mic_denied`, `unknown`), marks permanent vs. retryable errors, and provides exponential backoff delays.
2. **`src/lib/gemini-models-service.ts`:** Fetches `v1beta/models` using the user's stored Gemini key (without logging the key), filters Live-capable conversational models (`bidiGenerateContent`, excluding `-translate`/`-transcribe`/`robotics`) and text-capable models (`generateContent`), caches results, and migrates stale saved model IDs with a visible notice.
3. **Thin Wiring in Existing Files:**
   - `src/hooks/gemini-live/connectGemini.ts`:
     - Use `mainAssistantModelRef.current || GEMINI_LIVE_MODEL`.
     - Wrap `navigator.mediaDevices.getUserMedia({ audio: selectedDeviceId ? { deviceId: { exact: selectedDeviceId } } : true })` in a non-fatal try/catch: if mic is missing or permission denied, **continue connecting in text-only mode**, set mic muted, and emit a clear notice (`mic_missing` / `mic_denied`).
     - Log exact `onError` and `onClose` (`code` + `reason`) to `addLog`.
   - `src/hooks/useGeminiLive.ts`:
     - Pass `err` to `handleAutoReconnect(err)` and call `addLog('error', ...)` in `connect()`'s `catch`.
     - Use `live-error-classifier.ts` for exponential backoff and **stop immediately on permanent errors** (`invalid_key`, `model_not_found`, `quota_billing`).
     - Expose `lastConnectionError`, `micStatus` (`ready | missing | denied`), `audioInputDevices`, `selectedMicId`, `setSelectedMicId`, `retryConnect`.
   - `src/hooks/useAppLogic.ts` & `src/hooks/useTextAgent.ts`:
     - Keep typed chat working even without a mic (text-only Live session or fallback to Child Agent text model if Live is unavailable, per Q1 below).
   - `src/config/models-config.ts` & `src/components/modals/SettingsModal.tsx`:
     - Update curated fallback list (`gemini-3.8-live`, `gemini-4-live`, `gemini-3.1-flash-live-preview` for Main; `gemini-3.8-flash`, `gemini-3.7-flash`, `gemini-3.6-flash`, `gemini-3.5-flash` for Child).
     - Add **Refresh models** button, `"Recommended"` badge, real model IDs in labels, and startup stale-model migration notice.
   - `src/components/LogTerminal.tsx` / `src/components/modules/sidebar-right/ChatContextBar.tsx` (or status banner):
     - Add visible **Retry** + **Open Settings** actions on permanent/connection errors, and **Choose microphone** device selector + Windows permission hint when mic is missing/denied.

---

## 3. Risks & Mitigations
- **Audio input processor when `micStream` is null:** `connectGemini.ts` lines 751+ attach `AudioWorklet` / `ScriptProcessor` to `stream`. We must guard that section with `if (stream) { ... }` so text-only mode works cleanly without crashing.
- **API key exposure:** Redact `AIza...` in all error strings and logs.

---

## 4. Blocking Questions (Approve Before Phase 1)
1. **Typed Chat Fallback When Live Model Is Unavailable:** Should typed chat automatically fall back to the Child Agent text model (`useTextAgent`, e.g., `gemini-3.8-flash` / `gemini-3.5-flash`) with a visible notice when the Live WebSocket cannot connect?  
   *Recommendation:* **Yes** (default) — guarantees typed chat always works even if Live WebSocket is down or blocked.
2. **Default Models:** Should we set **Main Assistant** default to `gemini-3.8-live` (GA) or `gemini-4-live` (newest, also verified working in smoke test), and **Child Agent** default to `gemini-3.5-flash` / `gemini-3.8-flash` (whichever is present in the Models API on your key)?  
   *Recommendation:* **Main = `gemini-3.8-live`** (or `gemini-4-live` if you prefer newest) and **Child = `gemini-3.5-flash`** (verified present in your key's `v1beta/models` list; we'll check if `gemini-3.8-flash` is in your key's list or use the highest available Flash).
3. **Proceed with Phases 1–3?**  
   *Recommendation:* **Approve** to implement the fixes, resilient reconnects, text-only/mic-selector fallback, and live Model Slots UI.
