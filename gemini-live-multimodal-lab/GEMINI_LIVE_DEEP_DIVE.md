# Gemini Live API: Technical Deep Dive & Documentation

This document provides a comprehensive overview of the **Gemini 3.1 Flash Live API**, its capabilities, implementation patterns, and advanced features like tool calling and multimodal streaming.

---

## 1. Model Overview: Gemini 3.1 Flash Live
The `gemini-3.1-flash-live-preview` model is designed for **low-latency, real-time multimodal interaction**. Unlike standard chat models that operate in a request-response cycle, the Live API uses a **WebSocket-based streaming protocol** to handle continuous audio and video inputs.

### Core Capabilities
- **Real-time Voice**: Full-duplex audio streaming with sub-second latency.
- **Multimodal Vision**: Continuous processing of video frames (camera or screen).
- **Tool Calling**: Native support for function calling and grounding (Search/Maps).
- **Thinking Mode**: Advanced reasoning capabilities (configurable via `thinkingLevel`).
- **Interruption Handling**: Built-in logic to stop model output when user input is detected.

---

## 2. Implementation: The Streaming Lifecycle

### Connection Setup
The connection is established via `ai.live.connect()`. This requires a WebSocket-compatible environment.

```typescript
const session = await ai.live.connect({
  model: "gemini-3.1-flash-live-preview",
  config: {
    responseModalities: [Modality.AUDIO], // Required for voice
    speechConfig: {
      voiceConfig: { prebuiltVoiceConfig: { voiceName: "Zephyr" } },
    },
    systemInstruction: "Your persona and rules here...",
    tools: [{ googleSearch: {} }, { functionDeclarations: [...] }],
  },
  callbacks: {
    onopen: () => { /* Handle connection start */ },
    onmessage: (msg) => { /* Handle audio, text, and tool calls */ },
    onclose: () => { /* Handle cleanup */ },
  }
});
```

### Multimodal Inputs
Inputs are sent using `session.sendRealtimeInput()`.

1. **Audio**: Raw PCM 16kHz mono.
2. **Video/Screen**: JPEG frames (base64) sent at regular intervals (e.g., 1fps).
3. **Files**: Sent as `media` parts containing base64 data and MIME type.

---

## 3. Advanced Features & Automation

### Custom Tools (Function Calling)
Tools allow the model to interact with external systems. In this MVP, we demonstrate a `get_weather` tool.

**Definition:**
```typescript
const getWeatherTool = {
  name: "get_weather",
  parameters: {
    type: Type.OBJECT,
    properties: {
      location: { type: Type.STRING }
    }
  }
};
```

**Execution Flow:**
1. Model sends `toolCall`.
2. Client executes logic (or mocks it).
3. Client sends `sendToolResponse` back to the model.
4. Model continues the conversation using the tool's result.

### Tool Chaining
Gemini can chain multiple tool calls in a single turn. For example, it might search for a location, then call a custom tool to book a flight there. The Live API handles this by sending multiple `functionCalls` in the `toolCall` message.

---

## 4. Session Memory & History
The Live API is stateless by default. To implement "memory," we use two strategies:

1. **System Instruction Injection**: Pre-pend the `systemInstruction` with a summary of previous interactions.
2. **Initial Context Injection**: Send a hidden text message at the start of the session containing the last few turns of conversation.

In this MVP, we use **System Instruction Injection** for maximum reliability.

---

## 5. Model Settings & Controls

| Setting | Impact | Recommended Value |
| :--- | :--- | :--- |
| **Voice Name** | Changes the persona's voice. | `Zephyr` (Balanced) |
| **Thinking Level** | Controls reasoning depth vs latency. | `LOW` for real-time |
| **Search Grounding** | Enables real-time web access. | `ON` for factual queries |
| **Response Modalities** | Determines output type. | `[AUDIO]` for voice |

---

## 6. Developer Best Practices
- **Audio Synchronization**: Always use a jitter buffer or scheduling logic (like `PCMPlayer`) to prevent audio gaps.
- **Frame Rate**: Do not exceed 1-2 frames per second for video to avoid overwhelming the model and increasing costs.
- **Error Handling**: Always implement the `onerror` callback to handle WebSocket drops or API limits.
- **Privacy**: Ensure users are aware when camera or screen recording is active.

---

## 7. Troubleshooting
- **"Client is offline"**: Check your API key and network connection.
- **Audio Flickering**: Ensure your `PCMPlayer` is correctly scheduling chunks using `audioContext.currentTime`.
- **Tool Call Failures**: Verify that your `functionResponse` IDs match the `functionCall` IDs exactly.
