import { useState, useEffect, useCallback, useRef } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality, Type, FunctionDeclaration } from "@google/genai";
import { PCMPlayer, PCMCapturer } from '../lib/audio';
import { LiveConfig, ChatMessage, FileAttachment } from '../types';

// Mock Custom Tool for Automation Demonstration
const getWeatherTool: FunctionDeclaration = {
  name: "get_weather",
  description: "Get the current weather for a specified location.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      location: { type: Type.STRING, description: "The city and state, e.g. San Francisco, CA" },
      unit: { type: Type.STRING, enum: ["celsius", "fahrenheit"], description: "The temperature unit to use." }
    },
    required: ["location"]
  }
};

export function useGeminiLive(config: LiveConfig, previousHistory: ChatMessage[] = []) {
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [error, setError] = useState<string | null>(null);
  
  const sessionRef = useRef<any>(null);
  const playerRef = useRef<PCMPlayer | null>(null);
  const capturerRef = useRef<PCMCapturer | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const screenRef = useRef<HTMLVideoElement | null>(null);

  const addMessage = useCallback((role: ChatMessage['role'], text: string, type: ChatMessage['type'] = 'text', fileData?: ChatMessage['fileData']) => {
    setMessages(prev => [...prev, {
      id: Math.random().toString(36).substring(7),
      role,
      text,
      timestamp: Date.now(),
      type,
      fileData
    }]);
  }, []);

  const connect = useCallback(async () => {
    if (isConnected || isConnecting) return;
    setIsConnecting(true);
    setError(null);

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      
      playerRef.current = new PCMPlayer();
      capturerRef.current = new PCMCapturer((base64Data) => {
        if (sessionRef.current) {
          sessionRef.current.sendRealtimeInput({
            audio: { data: base64Data, mimeType: 'audio/pcm;rate=16000' }
          });
        }
      });

      // Inject history into system instruction
      const historyContext = previousHistory.length > 0 
        ? `\n\nPrevious conversation context:\n${previousHistory.map(m => `${m.role}: ${m.text}`).join('\n')}`
        : "";

      const session = await ai.live.connect({
        model: config.model,
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: config.voiceName } },
          },
          systemInstruction: config.systemInstruction + historyContext,
          tools: [
            ...(config.enableGoogleSearch ? [{ googleSearch: {} }] : []),
            ...(config.enableGoogleMaps ? [{ googleMaps: {} }] : []),
            { functionDeclarations: [getWeatherTool] }
          ],
          outputAudioTranscription: {},
        },
        callbacks: {
          onopen: () => {
            setIsConnected(true);
            setIsConnecting(false);
            capturerRef.current?.start();
            addMessage('system', 'Connected to Gemini Live');
          },
          onmessage: async (message: LiveServerMessage) => {
            const base64Audio = message.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
            if (base64Audio) {
              playerRef.current?.playChunk(base64Audio);
            }

            const modelTranscript = message.serverContent?.modelTurn?.parts?.[0]?.text;
            if (modelTranscript) {
              addMessage('model', modelTranscript, 'text');
            }

            if (message.serverContent?.interrupted) {
              playerRef.current?.stop();
              playerRef.current?.resume();
            }

            if (message.toolCall) {
              const call = message.toolCall.functionCalls[0];
              addMessage('system', `Tool Call: ${call.name}(${JSON.stringify(call.args)})`, 'tool-call');
              
              // Mock tool response
              if (call.name === 'get_weather') {
                const response = { location: call.args.location, temperature: 22, condition: "Sunny" };
                sessionRef.current.sendToolResponse({
                  functionResponses: [{
                    name: call.name,
                    id: call.id,
                    response: { result: response }
                  }]
                });
                addMessage('system', `Tool Response: ${JSON.stringify(response)}`, 'tool-response');
              }
            }
          },
          onclose: () => {
            setIsConnected(false);
            setIsConnecting(false);
            capturerRef.current?.stop();
            addMessage('system', 'Disconnected from Gemini Live');
          },
          onerror: (err) => {
            console.error('Gemini Live Error:', err);
            setError(err.message);
            setIsConnecting(false);
          }
        }
      });

      sessionRef.current = session;
    } catch (err: any) {
      setError(err.message);
      setIsConnecting(false);
    }
  }, [config, isConnected, isConnecting, addMessage, previousHistory]);

  const sendFiles = useCallback(async (attachments: FileAttachment[]) => {
    if (!sessionRef.current || attachments.length === 0) return;

    for (const attachment of attachments) {
      sessionRef.current.sendRealtimeInput({
        media: { // Using media field for file parts in Live API
          data: attachment.base64,
          mimeType: attachment.mimeType
        }
      });
      addMessage('user', `Sent file: ${attachment.file.name}`, 'file-upload', {
        name: attachment.file.name,
        mimeType: attachment.mimeType,
        size: attachment.file.size
      });
    }
  }, [addMessage]);

  const disconnect = useCallback(() => {
    if (sessionRef.current) {
      sessionRef.current.close();
      sessionRef.current = null;
    }
    capturerRef.current?.stop();
    playerRef.current?.stop();
    setIsConnected(false);
  }, []);

  const sendFrame = useCallback((videoElement: HTMLVideoElement) => {
    if (!sessionRef.current || !videoElement || videoElement.paused || videoElement.ended) return;

    if (!canvasRef.current) {
      canvasRef.current = document.createElement('canvas');
    }

    const canvas = canvasRef.current;
    canvas.width = videoElement.videoWidth;
    canvas.height = videoElement.videoHeight;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(videoElement, 0, 0);
      const base64Data = canvas.toDataURL('image/jpeg', 0.5).split(',')[1];
      sessionRef.current.sendRealtimeInput({
        video: { data: base64Data, mimeType: 'image/jpeg' }
      });
    }
  }, []);

  useEffect(() => {
    let interval: any;
    if (isConnected) {
      interval = setInterval(() => {
        if (videoRef.current) sendFrame(videoRef.current);
        if (screenRef.current) sendFrame(screenRef.current);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [isConnected, sendFrame]);

  return {
    isConnected,
    isConnecting,
    messages,
    error,
    connect,
    disconnect,
    sendFiles,
    videoRef,
    screenRef,
    addMessage
  };
}
