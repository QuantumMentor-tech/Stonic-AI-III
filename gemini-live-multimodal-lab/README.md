# Gemini Live Multimodal Lab (MVP)

## A. Executive Summary
The **Gemini Live Multimodal Lab** is a high-fidelity demonstration platform designed to showcase the full spectrum of the `gemini-3.1-flash-live-preview` model. It provides a real-time, low-latency environment where users can interact with Gemini via voice, video, screen sharing, and file attachments simultaneously.

## B. MVP Feature List
| Feature | Status | Description |
| :--- | :--- | :--- |
| **Live Voice** | ✅ Implemented | Full-duplex PCM 16kHz audio streaming with low-latency response. |
| **Multimodal Vision** | ✅ Implemented | Real-time frame capture (1fps) from Camera and Screen Share. |
| **File Uploads** | ✅ Implemented | Send images, PDFs, and text files as `media` parts in the Live stream. |
| **Custom Tools** | ✅ Implemented | Mock `get_weather` tool demonstrating automation and function calling. |
| **Session Memory** | ✅ Implemented | History persistence and context injection into new sessions. |
| **Grounding** | ✅ Implemented | Google Search integration for real-time web information. |
| **Thinking Mode** | 🚧 Preview | Simulated via system instructions for Live mode logic. |

## C. Technical Deep Dive
For a comprehensive guide on the Gemini Live API, its capabilities, and how to use it for automation and tool chaining, see:
👉 **[GEMINI_LIVE_DEEP_DIVE.md](./GEMINI_LIVE_DEEP_DIVE.md)**

## D. Folder Structure
- `/src/hooks/useGeminiLive.ts`: Core logic for API connection, media streaming, and tool handling.
- `/src/lib/audio.ts`: PCM audio processing utilities.
- `/src/types.ts`: Shared interfaces for config, messages, and file attachments.
- `/src/App.tsx`: The main dashboard UI with file upload and history management.

## E. Gemini Capability Matrix
| Capability | Supported | MVP | Location |
| :--- | :--- | :--- | :--- |
| Audio Input | Yes | Yes | `PCMCapturer` |
| Audio Output | Yes | Yes | `PCMPlayer` |
| Video Input | Yes | Yes | `useGeminiLive.sendFrame` |
| Screen Input | Yes | Yes | `useGeminiLive.sendFrame` |
| File Sending | Yes | Yes | `useGeminiLive.sendFiles` |
| Search Grounding | Yes | Yes | `LiveConfig.tools` |
| Function Calling | Yes | Yes | `onmessage` toolCall handler |
| Thinking Mode | Yes* | Yes | `LiveConfig.enableThinking` |

## F. Documentation & Setup
1. **Environment**: Set `GEMINI_API_KEY` in your secrets.
2. **Permissions**: Allow Microphone, Camera, and Screen Recording when prompted.
3. **Usage**: Click "Start Session" to begin. Toggle Camera/Screen to provide visual context. Use the paperclip icon to stage and send files.
4. **Developer Note**: The model expects PCM 16kHz mono for input and provides PCM 24kHz mono for output.

## G. Testing Checklist
- [ ] Voice: Can the model hear and respond?
- [ ] Vision: Can the model describe what it sees on camera?
- [ ] Screen: Can the model read code or text from the shared screen?
- [ ] Files: Can the model analyze an uploaded image or PDF?
- [ ] Tools: Does the model call `get_weather` when asked about the weather?
- [ ] Memory: Does the model remember context from a previous "End & Save" session?
