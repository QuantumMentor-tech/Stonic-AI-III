# Gemini-Live-2.5-Flash-Native-Audio - Complete Research Report

> **Purpose:** Yeh report `gemini-live-2.5-flash-native-audio` model ki har cheez cover karti hai — capabilities, pricing, integration guide, limitations, aur production readiness. Koi bhi developer ya product owner is report se model ko samajh kar apni app mein integrate kar sakta hai.
>
> **Date:** March 2026
> **Prepared for:** Cortexa Desktop App Team

---

## Table of Contents

1. [Model Identification](#1-model-identification)
2. [Native Audio vs Regular Audio — Key Difference](#2-native-audio-vs-regular-audio--key-difference)
3. [Input / Output Modalities](#3-input--output-modalities)
4. [Context Window & Token Limits](#4-context-window--token-limits)
5. [Pricing — Complete Breakdown](#5-pricing--complete-breakdown)
6. [Rate Limits](#6-rate-limits)
7. [Supported Features](#7-supported-features)
8. [Session Management](#8-session-management)
9. [WebSocket Protocol & API Integration](#9-websocket-protocol--api-integration)
10. [Supported Languages (70)](#10-supported-languages-70)
11. [Available HD Voices (30)](#11-available-hd-voices-30)
12. [Regional Availability](#12-regional-availability)
13. [Known Limitations & Issues](#13-known-limitations--issues)
14. [Best Practices (Google Official)](#14-best-practices-google-official)
15. [Production Readiness Assessment](#15-production-readiness-assessment)
16. [Current Cortexa Integration Analysis](#16-current-cortexa-integration-analysis)
17. [Recommendations for Cortexa](#17-recommendations-for-cortexa)
18. [Quick API Integration Guide](#18-quick-api-integration-guide)
19. [Sources & References](#19-sources--references)

---

## 1. Model Identification

| Property | Value |
|----------|-------|
| **GA Model ID** | `gemini-live-2.5-flash-native-audio` |
| **Preview Model ID** | `gemini-2.5-flash-native-audio-preview-12-2025` |
| **Release Date (GA)** | December 12, 2025 |
| **Knowledge Cutoff** | January 2025 |
| **Status** | **GA on Vertex AI** / Preview on Google AI Studio |
| **Preview Deprecation** | March 19, 2026 |
| **GA End of Life** | December 13, 2026 |
| **Family** | Gemini 2.5 Flash |
| **Type** | Real-time multimodal live streaming Model |

### Version Timeline
- `gemini-2.0-flash-live-001` — Legacy, pre-native audio
- `gemini-2.5-flash-native-audio-preview-12-2025` — Preview version (currently used in Cortexa)
- `gemini-live-2.5-flash-native-audio` — **GA version (recommended for production)**

> **Action Item:** Cortexa ko preview version se GA version pe migrate karna chahiye before March 19, 2026 deprecation.

---

## 2. Native Audio vs Regular Audio — Key Difference

### Purana Tarika (Regular/Non-Native Audio)
```
User Speech → STT (Speech-to-Text) → LLM (Text Processing) → TTS (Text-to-Speech) → Audio Output
```
- 3 alag models chain mein
- Har step pe latency add hoti hai (300-800ms total)
- Emotional context speech se text conversion mein LOST hota hai
- Tone, pitch, speed — sab lost

### Naya Tarika (Native Audio) ← YEH MODEL
```
User Speech → EK UNIFIED MODEL → Audio Output (directly)
```
- **Ek hi model** raw audio samajhta hai AUR directly audio generate karta hai
- **Sub-second latency** (~200-400ms)
- Model ko samajh aata hai ke user stressed hai, khush hai, ya confused hai
- Apna tone accordingly adjust karta hai
- Voice naturalness significantly better hai
- Verbosity, pacing, aur mood control hota hai

### Practical Example
| Scenario | Regular Audio | Native Audio |
|----------|--------------|--------------|
| User says "I'm frustrated" angrily | Model sees only text "I'm frustrated" | Model HEARS the angry tone + words |
| Response | Generic empathetic text read aloud | Empathetic tone + softer voice + appropriate pacing |
| Latency | 500-800ms | 200-400ms |

---

## 3. Input / Output Modalities

### Supported Inputs

| Modality | Supported | Format Details |
|----------|-----------|----------------|
| **Text** | YES | Plain text, system instructions |
| **Audio** | YES | PCM 16-bit, 16kHz, little-endian (primary) |
| **Video** | YES | JPEG frames, max 1 FPS |
| **Images** | YES | JPEG, sent as video frames |

### Supported Audio Input Formats
`audio/pcm`, `audio/wav`, `audio/mp3`, `audio/flac`, `audio/ogg`, `audio/webm`, `audio/m4a`, `audio/aac`

### Supported Outputs

| Modality | Supported | Format Details |
|----------|-----------|----------------|
| **Audio** | YES | PCM 16-bit, 24kHz, little-endian |
| **Text** | YES | Transcription of audio output available |
| **Images** | NO | Not supported |
| **Video** | NO | Not supported |

### Token Rates (Cost Calculation Ke Liye Important)

| Modality | Token Rate |
|----------|------------|
| **Audio** | 25 tokens/second |
| **Video** | 258 tokens/second |
| **Text** | Standard tokenization |

> **Example:** 1 minute audio = 60 sec × 25 tokens = 1,500 tokens

---

## 4. Context Window & Token Limits

| Property | GA (Vertex AI) | Preview (Google AI) |
|----------|---------------|---------------------|
| **Max Input Tokens** | 128,000 | 131,072 |
| **Max Output Tokens** | 64,000 | 8,192 |
| **Default Context Window** | 128K | 32K (upgradable) |

### Practical Calculations

| Modality | Tokens per Minute | Max Minutes in 128K Context |
|----------|------------------|----------------------------|
| **Audio only** | 1,500 | ~85 minutes (theoretical) |
| **Video only** | 15,480 | ~8 minutes |
| **Audio + Video** | 16,980 | ~7.5 minutes |

> **Note:** System instructions + conversation history bhi tokens consume karte hain, toh actual usable time kam hoga. Context compression se extend kar sakte hain.

---

## 5. Pricing — Complete Breakdown

### Google AI Studio / API Pricing (Per 1 Million Tokens)

| Modality | Price |
|----------|-------|
| **Text Input** | $0.50 |
| **Audio/Video Input** | $3.00 |
| **Text Output** | $2.00 |
| **Audio Output** | **$12.00** |

### Free Tier
| Feature | Free Tier |
|---------|-----------|
| **Text Input** | FREE |
| **Audio Input** | FREE |
| **Text Output** | FREE |
| **Audio Output** | FREE |
| **Catch** | Strict rate limits + Google may use data for product improvement |

### Vertex AI Pricing (Per 1 Million Tokens)

| Modality | Price |
|----------|-------|
| **Text Input** | $0.50 |
| **Audio/Video Input** | $3.00 |
| **Text Output** | $2.00 |
| **Audio Output** | **$12.00** |

### CRITICAL BILLING WARNING — Context Window Accumulation

Har conversational turn mein, aap **POORE accumulated context** ke tokens ke liye pay karte ho — sirf naye tokens ke liye nahi!

```
Turn 1: 1,000 tokens → Billed: 1,000 tokens
Turn 2: 1,000 new tokens → Billed: 2,000 tokens (Turn 1 + Turn 2)
Turn 3: 1,000 new tokens → Billed: 3,000 tokens (Turn 1 + 2 + 3)
Turn 10: 1,000 new tokens → Billed: 10,000 tokens (ALL turns combined!)
```

**Costs EXPONENTIALLY grow karti hain long conversations mein!**

### Practical Cost Examples

| Scenario | Approx Cost |
|----------|-------------|
| 1-minute voice chat | ~$0.02-0.05 |
| 5-minute voice chat | ~$0.15-0.30 |
| 15-minute voice chat (without compression) | ~$1.00-2.50 |
| 15-minute voice chat (with compression) | ~$0.40-0.80 |
| 1 hour continuous (with compression) | ~$2.00-5.00 |

> **Cost Control Tip:** Context compression LAZMI enable karo. Bina compression ke, costs 3-5x zyada ho sakte hain.

---

## 6. Rate Limits

### Google AI Studio

| Tier | RPM (Requests/Min) | TPM (Tokens/Min) | RPD (Requests/Day) |
|------|---------------------|-------------------|---------------------|
| **Free** | 10 | 250,000 | 250 |
| **Paid Tier 1** | 150-300 | Higher | Higher |

### Vertex AI

| Property | Limit |
|----------|-------|
| **Concurrent Sessions** | 1,000 (per project) |
| **Scaling** | Auto-scales within limit |

> **Free Tier Reality:** 10 RPM = sirf testing/development ke liye. Production ke liye LAZMI paid tier chahiye.

---

## 7. Supported Features

### Core Features

| Feature | Status | Notes |
|---------|--------|-------|
| **Real-time Audio Streaming** | YES | Bidirectional, sub-second latency |
| **Function Calling (Tool Use)** | YES | ~90% instruction adherence |
| **Google Search Grounding** | YES | Free during preview period |
| **System Instructions** | YES | Full custom persona support |
| **Barge-in (Interruption)** | YES | User can interrupt model mid-response |
| **Session Resumption** | YES | Token-based, 24hr validity |
| **Context Window Compression** | YES | Sliding window mechanism |
| **Audio Transcription** | YES | Both input & output transcripts available |
| **Multi-language** | YES | 70 languages supported |
| **Multiple HD Voices** | YES | 30 voices available |

### Advanced Features (Preview/Experimental)

| Feature | Status | Notes |
|---------|--------|-------|
| **Affective Dialog (Emotion)** | PREVIEW | v1alpha API required, model responds emotionally |
| **Proactive Audio** | PREVIEW | Model initiates conversation without user input |
| **Thinking Mode** | PREVIEW | Extended reasoning with budget control |
| **Text Overlay on Audio** | YES | Send text while audio is streaming |

### NOT Supported

| Feature | Status |
|---------|--------|
| **Batch API** | NO |
| **Caching** | NO — every turn reprocesses full context |
| **Code Execution** | NO |
| **Structured Output (JSON)** | NO — cannot guarantee JSON format |
| **Image Generation** | NO |
| **RAG Engine** | NO (use function calling instead) |
| **Video Output** | NO |

### Function Calling Details

| Mode | Behavior | Recommendation |
|------|----------|----------------|
| **BLOCKING** | Model waits for tool result before responding | **USE THIS** |
| **NON_BLOCKING** | Model responds immediately with hallucinated answer, updates later | AVOID — causes hallucination |

```javascript
// Function calling config
const config = {
  tools: [{ functionDeclarations: [...] }],
  toolConfig: {
    functionCallingConfig: {
      mode: "AUTO" // or "ANY" to force function calling
    }
  }
};
```

> **Warning:** NON_BLOCKING mode mein model hallucinated responses deta hai tool results aane se pehle. BLOCKING mode use karo for reliable results.

---

## 8. Session Management

### Session Duration Limits

| Session Type | Without Compression | With Compression |
|-------------|--------------------|--------------------|
| **Audio-only** | ~15 minutes max | **UNLIMITED** |
| **Audio + Video** | ~2 minutes max | **UNLIMITED** |
| **WebSocket lifetime** | ~10 minutes | ~10 minutes (use resumption) |

### Session Resumption (CRITICAL for Production)

Server periodically `SessionResumptionUpdate` messages bhejta hai with a resume token:

```javascript
// Server sends:
{
  "sessionResumptionUpdate": {
    "newHandle": "SESSION_TOKEN_HERE",
    "resumable": true
  }
}

// Client reconnects with:
const config = {
  sessionResumption: {
    handle: "SESSION_TOKEN_HERE" // Previously saved token
  }
};
```

| Property | Value |
|----------|-------|
| **Token Validity** | 2 hours |
| **Session Resumable For** | 24 hours |
| **Transparent to User** | Yes (seamless reconnect) |

### Context Window Compression

```javascript
const config = {
  contextWindowCompression: {
    slidingWindow: {
      triggerTokens: 102400,  // Trigger at 80% of 128K
      targetTokens: 51200     // Compress to 50% of 128K
    }
  }
};
```

| Property | Recommended Value | Notes |
|----------|------------------|-------|
| **triggerTokens** | 80% of context window | When to start compressing |
| **targetTokens** | 40-50% of context window | How much to compress to |

> **MANDATORY:** Production mein context compression + session resumption dono LAZMI enable karo. Bina iske, sessions timeout honge aur costs sky-high jayengi.

---

## 9. WebSocket Protocol & API Integration

### Connection Endpoint

**Google AI Studio:**
```
wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent
```

**Vertex AI:**
```
wss://{REGION}-aiplatform.googleapis.com/ws/google.cloud.aiplatform.v1beta1.LlmBidiService/BidiGenerateContent
```

### Client → Server Messages

| Message Type | Purpose |
|-------------|---------|
| `BidiGenerateContentSetup` | Initial session configuration (model, tools, voice, etc.) |
| `BidiGenerateContentClientContent` | Conversation history updates, text messages |
| `BidiGenerateContentRealtimeInput` | Real-time audio/video chunks |
| `BidiGenerateContentToolResponse` | Function call results |
| `ActivityStart` / `ActivityEnd` | Manual turn-taking signals |

### Server → Client Messages

| Message Type | Purpose |
|-------------|---------|
| `BidiGenerateContentSetupComplete` | Session ready |
| `BidiGenerateContentServerContent` | Model responses (audio + text) |
| `BidiGenerateContentToolCall` | Function call requests |
| `BidiGenerateContentToolCallCancellation` | Cancel pending function calls |
| `SessionResumptionUpdate` | Resume tokens for reconnection |
| `GoAway` | Server disconnect warning (includes `timeLeft`) |

### Audio Format Specifications

| Direction | Sample Rate | Bit Depth | Channels | Encoding |
|-----------|------------|-----------|----------|----------|
| **Input** | 16,000 Hz | 16-bit | 1 (mono) | PCM little-endian |
| **Output** | 24,000 Hz | 16-bit | 1 (mono) | PCM little-endian |

### Basic Connection Flow

```
1. Client opens WebSocket connection
2. Client sends BidiGenerateContentSetup (model, config, tools)
3. Server responds with BidiGenerateContentSetupComplete
4. Client starts sending audio chunks via BidiGenerateContentRealtimeInput
5. Server streams back audio response via BidiGenerateContentServerContent
6. If function call needed: Server sends ToolCall → Client processes → Client sends ToolResponse
7. Server periodically sends SessionResumptionUpdate
8. Before disconnect: Server sends GoAway with timeLeft
9. Client reconnects using saved resume token
```

---

## 10. Supported Languages (70)

### South Asian Languages (Cortexa Ke Liye Important)
**Urdu**, Hindi, Bengali, Gujarati, Kannada, Malayalam, Marathi, Nepali, Odia, Punjabi, Tamil, Telugu, Assamese

### Major Global Languages
English, Spanish, French, German, Chinese, Japanese, Korean, Arabic, Portuguese, Russian, Italian, Dutch, Turkish

### European Languages
Albanian, Armenian, Azerbaijani, Basque, Belarusian, Bosnian, Bulgarian, Catalan, Croatian, Czech, Danish, Estonian, Finnish, Galician, Georgian, Greek, Hungarian, Icelandic, Latvian, Lithuanian, Macedonian, Norwegian, Polish, Romanian, Serbian, Slovak, Slovenian, Swedish, Ukrainian

### Asian & Other Languages
Afrikaans, Amharic, Filipino, Indonesian, Kazakh, Khmer, Lao, Malay, Mongolian, Swahili, Thai, Uzbek, Vietnamese, Zulu, Hebrew

> **Key Takeaway:** Urdu, Hindi, English — teeno fully supported hain. Cortexa ke liye perfect hai.

---

## 11. Available HD Voices (30)

| Voice Name | Voice Name | Voice Name |
|------------|------------|------------|
| Zephyr | **Puck** (default) | **Charon** (Cortexa current) |
| Kore | Fenrir | Leda |
| Orus | Aoede | Callirrhoe |
| Autonoe | Enceladus | Iapetus |
| Umbriel | Algieba | Despina |
| Erinome | Algenib | Rasalgethi |
| Laomedeia | Achernar | Alnilam |
| Schedar | Gacrux | Pulcherrima |
| Achird | Zubenelgenubi | Vindemiatrix |
| Sadachbia | Sadaltager | Sulafat |

> **Cortexa Currently Uses:** `Charon` voice. 30 voices mein se choose kar sakte hain as per user preference.

### Voice Selection in Config
```javascript
const config = {
  speechConfig: {
    voiceConfig: {
      prebuiltVoiceConfig: {
        voiceName: "Charon" // or any of the 30 voices
      }
    }
  }
};
```

---

## 12. Regional Availability (Vertex AI GA)

### United States (7 Regions)
`us-central1`, `us-east1`, `us-east4`, `us-east5`, `us-south1`, `us-west1`, `us-west4`

### Europe (6 Regions)
`europe-central2`, `europe-north1`, `europe-southwest1`, `europe-west1`, `europe-west4`, `europe-west8`

### Asia-Pacific
Available via Google AI Studio globally. Vertex AI specific Asia regions — check latest docs.

> **Note:** Google AI Studio (API key based) globally accessible hai. Vertex AI specific regions mein hai.

---

## 13. Known Limitations & Issues

### Critical Issues (Community Reported)

| Issue | Severity | Details |
|-------|----------|---------|
| **Latency Degradation** | HIGH | 1-2 minutes ke baad latency sharp increase hoti hai. Community forums mein widely reported. |
| **Function Call Hallucination** | HIGH | NON_BLOCKING function calls mein model hallucinated responses deta hai before tool results arrive. |
| **WebSocket Timeout** | MEDIUM | ~10 min ke baad WebSocket drop hota hai. Session resumption se handle karo. |

### Feature Limitations

| Limitation | Impact |
|-----------|--------|
| **No Structured Output** | JSON format guarantee nahi — parsing unreliable |
| **No Caching** | Har turn mein full context reprocess = expensive |
| **No Code Execution** | Model code run nahi kar sakta |
| **No Image/Video Output** | Only audio + text output |
| **Limited Speech Rate Control** | Speed directly controllable nahi hai |
| **Turn-taking Not Fully Configurable** | Automatic VAD (Voice Activity Detection) hi primary hai |
| **Function Calling ~90% Adherence** | 10% cases mein tool call miss ya wrong ho sakta hai |

### Billing Concerns

| Concern | Details |
|---------|---------|
| **Accumulative Billing** | Har turn pe poora context bill hota hai |
| **Audio Output Expensive** | $12/1M tokens — text se 6x costly |
| **No Caching = Double Cost** | Same context repeatedly process hota hai |

---

## 14. Best Practices (Google Official Documentation Se)

### Audio Handling
- **Chunk Size:** 20-40ms audio chunks mein bhejo
- **Resample:** Microphone 44.1/48kHz ko **16kHz** mein convert karo before sending
- **Buffer Mat Karo:** Audio significantly buffer mat karo (e.g., 1 second) — real-time bhejo
- **Interruption:** Server `interrupted` signal pe client-side audio buffer **immediately discard** karo

### Session Management
- **Context Compression:** MANDATORY enable karo for sessions > 5 minutes
- **Session Resumption:** MANDATORY implement karo for reliability
- **GoAway Handling:** `GoAway` message pe immediately reconnect karo using resume token
- **Reconnect Strategy:** Exponential backoff with max 5 retries

### Language & Voice
- **Non-English:** Explicit instructions do: `"RESPOND IN URDU. YOU MUST RESPOND IN URDU"`
- **Voice Selection:** Test multiple voices — har voice ki personality different hai
- **Consistency:** Same voice use karo across sessions for user experience

### Function Calling
- **BLOCKING Mode:** Hamesha use karo — model waits for result
- **NON_BLOCKING Avoid Karo:** Hallucination issues hain
- **Single Function Prompts:** Best adherence single tool call per turn mein milti hai
- **Error Handling:** Tool response mein always success/failure status include karo

### Cost Optimization
- **Context Compression:** 40-50% reduction in token costs
- **Short System Instructions:** Concise raho — har token counts
- **Session Limits:** Maximum session duration enforce karo
- **Monitor Usage:** Token usage track karo per session

---

## 15. Production Readiness Assessment

### Overall Verdict: PRODUCTION READY (With Caveats)

### Scorecard

| Category | Score | Notes |
|----------|-------|-------|
| **Stability** | 7/10 | GA on Vertex AI, but latency issues reported |
| **Scalability** | 8/10 | 1,000 concurrent sessions, multi-region |
| **Feature Set** | 9/10 | Function calling, grounding, 70 languages, 30 voices |
| **Cost Efficiency** | 6/10 | Audio output expensive, accumulative billing |
| **Documentation** | 8/10 | Comprehensive Google docs available |
| **Community Support** | 7/10 | Active but some open issues |
| **Overall** | **7.5/10** | Production-ready with proper implementation |

### Strong Points
- GA on Vertex AI with 14-region support
- 1,000 concurrent sessions per project
- Session resumption + context compression = unlimited sessions
- 70 languages with **Urdu support**
- 30 HD voices
- Function calling + Google Search grounding
- Emotional intelligence (affective dialog)
- Free tier available for development/testing
- Sub-second latency for real-time conversations

### Production Concerns
- Latency degradation after 1-2 minutes (needs reconnect strategy)
- Context window billing gets expensive for long conversations
- No structured output (JSON guarantee nahi)
- No caching (every turn expensive)
- Some function calling hallucination (NON_BLOCKING mode)
- Preview features (affective dialog, proactive audio) still maturing
- 10-minute WebSocket lifetime requires robust reconnection

### Risk Mitigation Matrix

| Risk | Mitigation |
|------|-----------|
| Latency degradation | Auto-reconnect after 90 seconds or on detection |
| High costs | Context compression + session duration limits |
| WebSocket timeout | Session resumption with token caching |
| Function call hallucination | BLOCKING mode only |
| Network issues | Exponential backoff retry (max 5 attempts) |
| Model deprecation | Track Google's deprecation timeline, plan migration |

---

## 16. Current Cortexa Integration Analysis

### Currently Used Model
```
gemini-2.5-flash-native-audio-preview-12-2025 (PREVIEW)
```

### Key Configuration Files

| File | Purpose |
|------|---------|
| `src/hooks/gemini-live/constants.ts` | Model name, token budgets, timeouts |
| `src/hooks/gemini-live/connectGemini.ts` | WebSocket connection (479 lines) |
| `src/hooks/useGeminiLive.ts` | React hook wrapper |
| `src/config/gemini-config.ts` | System prompts, 57+ tools configuration |
| `src/lib/audio-helpers.ts` | PCM encoding/decoding utilities |

### Current Audio Pipeline
```
Microphone (44.1/48kHz)
    ↓ AudioContext resample
Input PCM (16kHz, mono)
    ↓ ScriptProcessor (512 samples)
Float32Array → Int16Array → Base64
    ↓ sendRealtimeInput()
[Gemini Processing]
    ↓ Base64 audio response
Decode → AudioBuffer (24kHz)
    ↓ AudioContext playback
Speaker Output
```

### Current Settings

| Setting | Current Value |
|---------|--------------|
| Model | `gemini-2.5-flash-native-audio-preview-12-2025` |
| Voice | `Charon` |
| Input Sample Rate | 16,000 Hz |
| Output Sample Rate | 24,000 Hz |
| Context Budget | 200,000 tokens |
| Compression Trigger | 400,000 tokens |
| Compression Target | 200,000 tokens |
| Thinking Budget | 4,096 tokens (when enabled) |
| Max Reconnect Attempts | 5 |
| Reconnect Delay | 3,000 ms |
| Silence Duration | 800 ms |
| Tools Count | 57+ across 11 categories |

---

## 17. Recommendations for Cortexa

### Immediate Actions (Before March 19, 2026)

1. **Migrate to GA Model**
   ```
   OLD: gemini-2.5-flash-native-audio-preview-12-2025
   NEW: gemini-live-2.5-flash-native-audio
   ```
   Preview version March 19, 2026 ko deprecate hoga.

2. **Verify Session Resumption** — Already implemented hai, but test karo ke GA model ke saath correctly kaam karta hai.

3. **Test All 57+ Tools** — GA model ke saath function calling behavior different ho sakta hai.

### Cost Optimization

4. **Context Compression Tune Karo:**
   - Current: Trigger=400K, Target=200K
   - GA Model: Trigger=102K (80% of 128K), Target=51K (40% of 128K)
   - Context window 128K hai GA mein, current settings 400K trigger kahi zyada hai

5. **Session Duration Tracking** — Per-session cost monitoring implement karo.

6. **Audio Output Transcription** — Agar text sufficient hai kisi case mein, toh text output use karo (6x cheaper than audio).

### Quality Improvements

7. **Latency Monitoring** — Add auto-reconnect trigger jab latency threshold cross kare.

8. **BLOCKING Function Calls** — Ensure all tool calls BLOCKING mode mein hain.

9. **Urdu Language Instruction** — System prompt mein explicit language instruction add karo for better Urdu handling.

10. **Voice A/B Testing** — Users ko 2-3 voice options do (Charon, Puck, Kore) for better experience.

---

## 18. Quick API Integration Guide

### Using Google AI SDK (JavaScript/TypeScript)

#### Installation
```bash
npm install @google/genai
```

#### Basic Connection
```typescript
import { GoogleGenAI, Modality } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: "YOUR_API_KEY" });

const session = await ai.live.connect({
  model: "gemini-live-2.5-flash-native-audio",
  config: {
    responseModalities: [Modality.AUDIO],
    speechConfig: {
      voiceConfig: {
        prebuiltVoiceConfig: {
          voiceName: "Charon"
        }
      }
    },
    systemInstruction: "You are a helpful voice assistant. Respond in Urdu.",
    contextWindowCompression: {
      slidingWindow: {
        triggerTokens: 102400,
        targetTokens: 51200
      }
    }
  }
});
```

#### Sending Audio
```typescript
// Send real-time audio chunk
session.sendRealtimeInput({
  media: {
    data: base64AudioChunk,
    mimeType: "audio/pcm;rate=16000"
  }
});
```

#### Receiving Audio
```typescript
session.on("audio", (audioData) => {
  // audioData is base64 encoded PCM at 24kHz
  const buffer = decodeBase64ToArrayBuffer(audioData);
  playAudio(buffer);
});
```

#### Function Calling Setup
```typescript
const session = await ai.live.connect({
  model: "gemini-live-2.5-flash-native-audio",
  config: {
    tools: [{
      functionDeclarations: [{
        name: "get_weather",
        description: "Get current weather for a location",
        parameters: {
          type: "object",
          properties: {
            location: { type: "string", description: "City name" }
          },
          required: ["location"]
        }
      }]
    }]
  }
});

// Handle function calls
session.on("toolCall", async (toolCall) => {
  const result = await executeFunction(toolCall.name, toolCall.args);
  session.sendToolResponse({
    functionResponses: [{
      id: toolCall.id,
      response: result
    }]
  });
});
```

#### Session Resumption
```typescript
let resumeToken = null;

session.on("sessionResumptionUpdate", (update) => {
  if (update.resumable) {
    resumeToken = update.newHandle;
    // Save to persistent storage
  }
});

// Reconnect using saved token
const newSession = await ai.live.connect({
  model: "gemini-live-2.5-flash-native-audio",
  config: {
    sessionResumption: {
      handle: resumeToken
    }
  }
});
```

#### Using OAuth (Vertex AI)
```typescript
const ai = new GoogleGenAI({
  vertexai: true,
  project: "YOUR_PROJECT_ID",
  location: "us-central1"
});

// Or with access token
const ai = new GoogleGenAI({
  googleAuthOptions: {
    accessToken: oauthAccessToken
  }
});
```

---

## 19. Sources & References

| Source | URL |
|--------|-----|
| Gemini Live API Overview | https://ai.google.dev/gemini-api/docs/live-api |
| Gemini Live API Capabilities | https://ai.google.dev/gemini-api/docs/live-guide |
| Model Card | https://ai.google.dev/gemini-api/docs/models/gemini-2.5-flash-native-audio-preview-12-2025 |
| Google AI Pricing | https://ai.google.dev/gemini-api/docs/pricing |
| Vertex AI Pricing | https://cloud.google.com/vertex-ai/generative-ai/pricing |
| Vertex AI Live API Docs | https://docs.cloud.google.com/vertex-ai/generative-ai/docs/live-api |
| Live API WebSocket Reference | https://ai.google.dev/api/live |
| Session Management | https://ai.google.dev/gemini-api/docs/live-session |
| Best Practices | https://ai.google.dev/gemini-api/docs/live-api/best-practices |
| Rate Limits | https://ai.google.dev/gemini-api/docs/rate-limits |
| Speech Generation | https://ai.google.dev/gemini-api/docs/speech-generation |
| Native Audio Blog | https://blog.google/technology/google-deepmind/gemini-2-5-native-audio/ |
| Audio Updates Blog | https://blog.google/products/gemini/gemini-audio-model-updates/ |
| Vertex AI Native Audio Guide | https://cloud.google.com/blog/topics/developers-practitioners/how-to-use-gemini-live-api-native-audio-in-vertex-ai |
| Latency Issues (Forum) | https://discuss.ai.google.dev/t/gemini-2-5-flash-native-audio-api-has-latency-issues/109064 |
| Hallucination Bug (GitHub) | https://github.com/googleapis/python-genai/issues/1894 |

---

> **Report Prepared By:** Claude Code (Research Agent)
> **Last Updated:** March 2026
> **Next Review:** Before Preview Deprecation (March 19, 2026)
