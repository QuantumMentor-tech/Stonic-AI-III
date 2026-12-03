import { GoogleGenAI, Modality, ThinkingLevel } from "@google/genai";

export interface LiveConfig {
  model: string;
  systemInstruction: string;
  voiceName: "Puck" | "Charon" | "Kore" | "Fenrir" | "Zephyr";
  enableGoogleSearch: boolean;
  enableGoogleMaps: boolean;
  enableThinking: boolean;
  thinkingLevel: ThinkingLevel;
}

export const DEFAULT_CONFIG: LiveConfig = {
  model: "gemini-3.1-flash-live-preview",
  systemInstruction: "You are a helpful, real-time multimodal assistant. You can see the user's camera, their screen, and hear their voice. You can also perform web searches and use custom tools.",
  voiceName: "Zephyr",
  enableGoogleSearch: true,
  enableGoogleMaps: false,
  enableThinking: false,
  thinkingLevel: ThinkingLevel.LOW,
};

export interface ChatMessage {
  id: string;
  role: "user" | "model" | "system";
  text: string;
  timestamp: number;
  type: "text" | "audio-transcript" | "tool-call" | "tool-response" | "file-upload";
  fileData?: {
    name: string;
    mimeType: string;
    size: number;
  };
}

export interface FileAttachment {
  id: string;
  file: File;
  base64: string;
  mimeType: string;
}

export interface SessionHistory {
  id: string;
  startTime: number;
  messages: ChatMessage[];
}
