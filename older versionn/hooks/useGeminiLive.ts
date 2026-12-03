import { useState, useRef, useCallback, useEffect } from 'react';
import {
  GoogleGenAI,
  Modality,
  LiveServerMessage,
  StartSensitivity,
  EndSensitivity,
  ThinkingLevel,
} from '@google/genai';
import { decode, decodeAudioData, createBlob } from '../lib/audio-helpers';
import { Message, ConnectionStatus } from '../types';
import { SystemLog, UseGeminiLiveProps, AttachmentContext, AttachedFile } from '../types/gemini-live';
import { tools, getSystemInstruction } from '../config/gemini-config';
import { handleToolCalls } from '../lib/gemini-tool-runner';
import { prepareAttachmentsForLive } from '../lib/live-attachment-context';

// Safely access electronAPI from window
const electronAPI = (window as any).electronAPI;

const LIVE_MODEL = 'gemini-3.1-flash-live-preview';
const DEFAULT_VOICE = 'Charon';
const FALLBACK_VOICE = 'Kore';

export const useGeminiLive = ({
  onSpeakingChanged,
  onImageGenerated,
  onMemoriesUpdated,
  userProfile,
  onDiagramGenerated,
  onVisualizingChanged,
  vaultInfo,
  initialHistory = [],
  onDashboardUpdated,
  onYouTubePlay,
  attachedFiles = [],
}: UseGeminiLiveProps = {}) => {
  const [status, setStatus] = useState<ConnectionStatus>(ConnectionStatus.DISCONNECTED);
  const [messages, setMessages] = useState<Message[]>(initialHistory);
  const [currentInput, setCurrentInput] = useState('');
  const [currentOutput, setCurrentOutput] = useState('');
  const [currentThought, setCurrentThought] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const thinkingEnabledRef = useRef(true);
  const [thinkingEnabled, setThinkingEnabledState] = useState(true);
  const currentTurnHasThinkingRef = useRef(false);
  const currentThoughtRef = useRef('');
  const [logs, setLogs] = useState<SystemLog[]>([]);

  const attachedFilesRef = useRef(attachedFiles);
  const attachmentContextRef = useRef<AttachmentContext | null>(null);
  const apiKeyRef = useRef<string | null>(null);

  useEffect(() => {
    attachedFilesRef.current = attachedFiles;
  }, [attachedFiles]);

  const setThinkingEnabled = useCallback((enabled: boolean) => {
    setThinkingEnabledState(enabled);
    thinkingEnabledRef.current = enabled;
  }, []);

  const addLog = useCallback((type: SystemLog['type'], message: string, details?: any) => {
    const newLog: SystemLog = {
      id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      timestamp: Date.now(),
      type,
      message,
      details,
    };
    setLogs(prev => [...prev.slice(-99), newLog]);

    const timestamp = new Date().toLocaleTimeString();
    const prefix = `[STONIC-DEBUG ${timestamp}]`;
    if (type === 'error') console.error(`${prefix} ERROR ${message}`, details || '');
    else if (type === 'warning') console.warn(`${prefix} WARN ${message}`, details || '');
    else if (type === 'tool') {
      console.log(
        `%c${prefix} TOOL ${message}`,
        'color: #00e5ff; font-weight: bold; border-left: 3px solid #00e5ff; padding-left: 5px;',
        details || '',
      );
    } else if (type === 'success') {
      console.log(`%c${prefix} OK ${message}`, 'color: #00ff8f; font-weight: bold;', details || '');
    } else {
      console.log(`${prefix} INFO ${message}`, details || '');
    }
  }, []);

  const audioContextInputRef = useRef<AudioContext | null>(null);
  const audioContextOutputRef = useRef<AudioContext | null>(null);
  const outputAnalyserRef = useRef<AnalyserNode | null>(null);
  const inputAnalyserRef = useRef<AnalyserNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const sessionRef = useRef<any>(null);
  const micStreamRef = useRef<MediaStream | null>(null);

  const cleanup = useCallback(() => {
    console.log('Cleaning up session and audio...');
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach(track => track.stop());
    }
    if (audioContextInputRef.current && audioContextInputRef.current.state !== 'closed') {
      audioContextInputRef.current.close();
    }
    if (audioContextOutputRef.current && audioContextOutputRef.current.state !== 'closed') {
      audioContextOutputRef.current.close();
    }
    if (sessionRef.current) {
      try {
        sessionRef.current.close();
      } catch (e) {
        console.warn('Error closing session:', e);
      }
    }

    micStreamRef.current = null;
    audioContextInputRef.current = null;
    audioContextOutputRef.current = null;
    sessionRef.current = null;
    nextStartTimeRef.current = 0;
    sourcesRef.current.clear();
    currentThoughtRef.current = '';
    attachmentContextRef.current = null;
    setStatus(ConnectionStatus.DISCONNECTED);
    onSpeakingChanged?.(false);
  }, [onSpeakingChanged]);

  const queueAudioChunk = useCallback(async (base64Audio: string) => {
    if (!base64Audio || !audioContextOutputRef.current) return;

    setIsThinking(false);
    onSpeakingChanged?.(true);
    const ctx = audioContextOutputRef.current;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    nextStartTimeRef.current = Math.max(nextStartTimeRef.current, ctx.currentTime);

    try {
      const audioBuffer = await decodeAudioData(decode(base64Audio), ctx, 24000, 1);
      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(outputAnalyserRef.current!);

      source.addEventListener('ended', () => {
        sourcesRef.current.delete(source);
        if (sourcesRef.current.size === 0) {
          onSpeakingChanged?.(false);
        }
      });

      source.start(nextStartTimeRef.current);
      nextStartTimeRef.current += audioBuffer.duration;
      sourcesRef.current.add(source);
    } catch (err) {
      console.error('Error playing audio chunk:', err);
    }
  }, [onSpeakingChanged]);

  const isVoiceConfigError = (err: any) => {
    const detail = `${err?.message || ''} ${err?.status || ''} ${err?.cause?.message || ''}`.toLowerCase();
    return detail.includes('voice') || detail.includes('prebuiltvoiceconfig') || detail.includes('invalid_argument');
  };

  const buildThinkingConfig = () =>
    thinkingEnabledRef.current
      ? {
          includeThoughts: true,
          thinkingLevel: ThinkingLevel.LOW,
        }
      : {
          includeThoughts: false,
          thinkingLevel: ThinkingLevel.MINIMAL,
        };

  const connect = async () => {
    try {
      setStatus(ConnectionStatus.CONNECTING);
      setError(null);

      const apiKey = await electronAPI.invoke('get-gemini-token');
      if (!apiKey) {
        throw new Error('Could not retrieve API Key');
      }
      apiKeyRef.current = apiKey;

      const inputCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
      const outputCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });

      await inputCtx.resume();
      await outputCtx.resume();

      audioContextInputRef.current = inputCtx;
      audioContextOutputRef.current = outputCtx;

      const outAnalyser = outputCtx.createAnalyser();
      outAnalyser.fftSize = 256;
      outAnalyser.connect(outputCtx.destination);
      outputAnalyserRef.current = outAnalyser;

      const inAnalyser = inputCtx.createAnalyser();
      inAnalyser.fftSize = 256;
      inputAnalyserRef.current = inAnalyser;

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;

      const ai = new GoogleGenAI({ apiKey });
      let sessionPromise: Promise<any>;

      const createSession = (voiceName: string) =>
        ai.live.connect({
          model: LIVE_MODEL,
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: { prebuiltVoiceConfig: { voiceName } },
            },
            realtimeInputConfig: {
              automaticActivityDetection: {
                startOfSpeechSensitivity: StartSensitivity.START_SENSITIVITY_LOW,
                endOfSpeechSensitivity: EndSensitivity.END_SENSITIVITY_HIGH,
                silenceDurationMs: 800,
              },
            },
            thinkingConfig: buildThinkingConfig(),
            tools: tools as any,
            systemInstruction: getSystemInstruction(userProfile, vaultInfo, initialHistory),
            outputAudioTranscription: {},
            inputAudioTranscription: {},
          },
          callbacks: {
            onopen: () => {
              addLog('success', `Stonic Live engine connected (${LIVE_MODEL})`);
              setStatus(ConnectionStatus.CONNECTED);
              console.log(
                '%c[STONIC-SESSION] Established @ ' + new Date().toLocaleTimeString(),
                'background: #004411; color: white; padding: 2px 5px; border-radius: 3px;',
              );

              if (inputCtx && stream) {
                try {
                  const source = inputCtx.createMediaStreamSource(stream);
                  const scriptProcessor = inputCtx.createScriptProcessor(512, 1, 1);
                  source.connect(inputAnalyserRef.current!);

                  scriptProcessor.onaudioprocess = (e) => {
                    const inputData = e.inputBuffer.getChannelData(0);
                    const pcmBlob = createBlob(inputData);
                    sessionPromise
                      .then(session => {
                        session.sendRealtimeInput({ audio: pcmBlob });
                      })
                      .catch(err => {
                        if (status === ConnectionStatus.CONNECTED) {
                          console.warn('[STONIC-DEBUG] Lost audio heartbeat:', err.message);
                        }
                      });
                  };

                  source.connect(scriptProcessor);
                  scriptProcessor.connect(inputCtx.destination);
                  addLog('info', 'Microphone hardware linked to AI session');
                } catch (err) {
                  console.error('[STONIC-DEBUG] Audio Source Linking Failed:', err);
                  setError('Could not start microphone stream.');
                }
              }
            },
            onmessage: async (message: LiveServerMessage) => {
              const parts = message.serverContent?.modelTurn?.parts ?? [];

              for (const part of parts) {
                if (part.inlineData?.data && (!part.inlineData.mimeType || part.inlineData.mimeType.startsWith('audio/'))) {
                  await queueAudioChunk(part.inlineData.data);
                }

                if (part.thought && part.text && thinkingEnabledRef.current) {
                  if (!currentTurnHasThinkingRef.current) {
                    currentThoughtRef.current = '';
                    setCurrentThought('');
                    currentTurnHasThinkingRef.current = true;
                  }

                  setIsThinking(true);
                  setCurrentThought(prev => {
                    if (prev.endsWith(part.text as string)) return prev;
                    const nextThought = prev + (prev ? ' ' : '') + part.text;
                    currentThoughtRef.current = nextThought;
                    return nextThought;
                  });
                }
              }

              if (message.serverContent?.interrupted) {
                console.log('Model interrupted');
                sourcesRef.current.forEach(source => {
                  try {
                    source.stop();
                  } catch (e) {}
                });
                sourcesRef.current.clear();
                nextStartTimeRef.current = 0;
                onSpeakingChanged?.(false);
                setIsThinking(false);
                currentThoughtRef.current = '';
                setCurrentThought('');
                setCurrentInput('');
                setCurrentOutput('');
              }

              if (message.serverContent?.inputTranscription) {
                const text = message.serverContent.inputTranscription.text;
                setCurrentInput(prev => prev + text);
              }

              if (message.serverContent?.outputTranscription) {
                const text = message.serverContent.outputTranscription.text;
                setCurrentOutput(prev => {
                  const newOutput = prev + text;
                  setMessages(msgs => {
                    const lastMsg = msgs[msgs.length - 1];
                    if (lastMsg && lastMsg.role === 'assistant' && lastMsg.isStreaming) {
                      const updated = [...msgs];
                      updated[updated.length - 1] = { ...lastMsg, text: newOutput };
                      return updated;
                    }

                    return [
                      ...msgs,
                      {
                        id: `streaming-a-${Date.now()}`,
                        role: 'assistant',
                        text: newOutput,
                        timestamp: Date.now(),
                        isStreaming: true,
                      },
                    ];
                  });
                  return newOutput;
                });
              }

              if (message.serverContent?.turnComplete) {
                const finalThought = currentThoughtRef.current;
                setIsThinking(false);
                currentTurnHasThinkingRef.current = false;

                setCurrentInput(val => {
                  const cleanVal = val?.trim();
                  if (cleanVal) {
                    setMessages(msgs => {
                      const exists = msgs.some(
                        m => m.role === 'user' && m.text.trim() === cleanVal && Date.now() - m.timestamp < 5000,
                      );
                      if (exists) return msgs;

                      const newUserMsg = {
                        id: `${Date.now()}-u`,
                        role: 'user' as const,
                        text: cleanVal,
                        timestamp: Date.now(),
                      };

                      const lastMsg = msgs[msgs.length - 1];
                      if (lastMsg && lastMsg.role === 'assistant') {
                        const newMsgs = [...msgs];
                        newMsgs.splice(newMsgs.length - 1, 0, newUserMsg);
                        return newMsgs;
                      }

                      return [...msgs, newUserMsg];
                    });
                  }
                  return '';
                });

                setCurrentOutput(() => {
                  setMessages(msgs => {
                    const lastMsg = msgs[msgs.length - 1];
                    if (lastMsg && lastMsg.role === 'assistant' && lastMsg.isStreaming) {
                      const updated = [...msgs];
                      updated[updated.length - 1] = {
                        ...lastMsg,
                        id: `${Date.now()}-a`,
                        isStreaming: false,
                        thought: finalThought || undefined,
                      };
                      return updated;
                    }
                    return msgs;
                  });
                  return '';
                });
              }

              if (message.toolCall) {
                const calls = message.toolCall.functionCalls;
                if (calls) {
                  sessionPromise.then(session => {
                    handleToolCalls(calls, session, {
                      addLog,
                      onVisualizingChanged,
                      onImageGenerated,
                      onDiagramGenerated,
                      onMemoriesUpdated,
                      onDashboardUpdated,
                      electronAPI,
                      apiKey,
                      onYouTubePlay,
                      getAttachedFiles: () => attachedFilesRef.current,
                      getAttachmentContext: () => attachmentContextRef.current,
                      cleanup,
                    });
                  });
                }
              }
            },
            onerror: (e) => {
              console.error('%c[STONIC-CRITICAL] WebSocker Error:', 'background: #440000; color: white;', e);
              addLog('error', 'Session error occurred', e);
              setError('Connection lost. Please try again.');
              cleanup();
            },
            onclose: (e) => {
              console.warn(
                `%c[STONIC-DISCONNECT] Closed | Code: ${e.code} | Reason: ${e.reason || 'No specific reason'}`,
                'color: orange; font-weight: bold;',
              );
              addLog('info', `Session closed (Code: ${e.code})`);
              cleanup();
            },
          },
        });

      sessionPromise = createSession(DEFAULT_VOICE);

      try {
        sessionRef.current = await sessionPromise;
      } catch (voiceError: any) {
        if (!isVoiceConfigError(voiceError)) {
          throw voiceError;
        }

        addLog('warning', `Voice "${DEFAULT_VOICE}" was rejected, retrying with "${FALLBACK_VOICE}"`);
        sessionPromise = createSession(FALLBACK_VOICE);
        sessionRef.current = await sessionPromise;
      }
    } catch (err: any) {
      console.error('Connection failed during setup:', err);
      setError(err.message || 'Failed to initialize session');
      setStatus(ConnectionStatus.ERROR);
      cleanup();
    }
  };

  useEffect(() => {
    return cleanup;
  }, [cleanup]);

  const sendVideoFrame = useCallback((base64Data: string) => {
    if (sessionRef.current && status === ConnectionStatus.CONNECTED) {
      try {
        sessionRef.current.sendRealtimeInput({
          video: {
            data: base64Data,
            mimeType: 'image/jpeg',
          },
        });
      } catch (err) {
        console.error('Error sending video frame:', err);
      }
    }
  }, [status]);

  const sendTextMessage = useCallback((text: string, silent: boolean = false) => {
    if (sessionRef.current && status === ConnectionStatus.CONNECTED) {
      try {
        sessionRef.current.sendRealtimeInput({ text });

        if (!silent) {
          setMessages(prev => [
            ...prev,
            {
              id: `${Date.now()}-u`,
              role: 'user',
              text,
              timestamp: Date.now(),
            },
          ]);
          addLog('info', `User sent message: ${text.substring(0, 30)}${text.length > 30 ? '...' : ''}`);
        } else {
          addLog('info', 'Sent background system command');
        }
      } catch (err) {
        console.error('Error sending text message:', err);
      }
    }
  }, [status, addLog]);

  const sendMultimodalMessage = useCallback(async (text: string, attachments: AttachedFile[]) => {
    if (!(sessionRef.current && status === ConnectionStatus.CONNECTED)) {
      addLog('warning', 'Connection unavailable. Establish session before sending files.');
      return;
    }

    try {
      const apiKey = apiKeyRef.current || (await electronAPI.invoke('get-gemini-token'));
      if (!apiKey) {
        throw new Error('Could not retrieve API Key');
      }
      apiKeyRef.current = apiKey;

      const normalizedAttachments = attachments.map(file => ({
        ...file,
        data: file.data.includes(',') ? file.data.split(',')[1] : file.data,
      }));
      const fileNames = normalizedAttachments.map(file => file.name).join(', ');

      addLog('info', `Preparing ${normalizedAttachments.length} attachments for Gemini Live 3.1`, { fileNames });

      const { imageAttachments, attachmentContext } = await prepareAttachmentsForLive({
        apiKey,
        attachments: normalizedAttachments,
        userPrompt: text,
      });

      attachmentContextRef.current = attachmentContext;

      for (const file of imageAttachments) {
        sessionRef.current.sendRealtimeInput({
          video: {
            data: file.data,
            mimeType: file.mimeType,
          },
        });
        addLog('tool', `Prepared live image context for ${file.name}`, {
          sizeKB: `${Math.round((file.data.length * 0.75) / 1024)} KB`,
        });
      }

      sessionRef.current.sendRealtimeInput({ text: attachmentContext.promptText });

      const displayText = text || `[Attached ${normalizedAttachments.length} files: ${fileNames}]`;
      setMessages(prev => [
        ...prev,
        {
          id: `${Date.now()}-u`,
          role: 'user',
          text: displayText,
          timestamp: Date.now(),
        },
      ]);

      addLog('success', 'Multimodal message sent through Live 3.1 compatibility pipeline', {
        imagesStreamed: imageAttachments.length,
        filesPreprocessed: attachmentContext.files.filter(file => file.delivery === 'preprocessed-context').length,
      });
    } catch (err: any) {
      console.error('Multimodal transmission failed:', err);
      addLog('error', `Transmission Error: ${err.message}`);
    }
  }, [status, addLog]);

  return {
    connect,
    disconnect: cleanup,
    status,
    messages,
    currentInput,
    currentOutput,
    error,
    analyser: outputAnalyserRef.current,
    micAnalyser: inputAnalyserRef.current,
    sendVideoFrame,
    sendTextMessage,
    sendMultimodalMessage,
    currentThought,
    isThinking,
    thinkingEnabled,
    setThinkingEnabled,
    addLog,
    logs,
  };
};
