import { GoogleGenAI, Modality } from '@google/genai';

export interface PrebuiltVoiceInfo {
  id: string;
  tone: string;
  presentation: 'female' | 'male' | 'neutral';
}

/**
 * Official 30 Gemini Prebuilt Studio Voices (Gemini Live & TTS API).
 */
export const GEMINI_PREBUILT_VOICES: PrebuiltVoiceInfo[] = [
  { id: 'Zephyr', tone: 'Bright', presentation: 'female' },
  { id: 'Puck', tone: 'Upbeat', presentation: 'male' },
  { id: 'Charon', tone: 'Informative', presentation: 'male' },
  { id: 'Kore', tone: 'Firm', presentation: 'female' },
  { id: 'Fenrir', tone: 'Excitable', presentation: 'male' },
  { id: 'Leda', tone: 'Youthful', presentation: 'female' },
  { id: 'Orus', tone: 'Firm', presentation: 'male' },
  { id: 'Aoede', tone: 'Breezy', presentation: 'female' },
  { id: 'Callirrhoe', tone: 'Easy-going', presentation: 'female' },
  { id: 'Autonoe', tone: 'Bright', presentation: 'female' },
  { id: 'Enceladus', tone: 'Breathy', presentation: 'male' },
  { id: 'Iapetus', tone: 'Clear', presentation: 'male' },
  { id: 'Umbriel', tone: 'Easy-going', presentation: 'male' },
  { id: 'Algieba', tone: 'Smooth', presentation: 'male' },
  { id: 'Despina', tone: 'Smooth', presentation: 'female' },
  { id: 'Erinome', tone: 'Clear', presentation: 'female' },
  { id: 'Algenib', tone: 'Gravelly', presentation: 'male' },
  { id: 'Rasalgethi', tone: 'Informative', presentation: 'male' },
  { id: 'Laomedeia', tone: 'Upbeat', presentation: 'female' },
  { id: 'Achernar', tone: 'Soft', presentation: 'female' },
  { id: 'Alnilam', tone: 'Firm', presentation: 'male' },
  { id: 'Schedar', tone: 'Even', presentation: 'male' },
  { id: 'Gacrux', tone: 'Mature', presentation: 'female' },
  { id: 'Pulcherrima', tone: 'Forward', presentation: 'female' },
  { id: 'Achird', tone: 'Friendly', presentation: 'male' },
  { id: 'Zubenelgenubi', tone: 'Casual', presentation: 'male' },
  { id: 'Vindemiatrix', tone: 'Gentle', presentation: 'female' },
  { id: 'Sadachbia', tone: 'Lively', presentation: 'female' },
  { id: 'Sadaltager', tone: 'Knowledgeable', presentation: 'male' },
  { id: 'Sulafat', tone: 'Warm', presentation: 'female' },
];

export const ALLOWED_GEMINI_VOICE_NAMES = new Set(GEMINI_PREBUILT_VOICES.map((v) => v.id));

export interface VoiceProvider {
  readonly id: string;
  resolveVoiceName(requestedVoice?: string | null, fallbackVoice?: string): string;
  previewVoice(args: {
    voiceName: string;
    sampleText?: string;
    apiKey: string;
  }): Promise<{ success: boolean; error?: string }>;
}

const DEFAULT_TTS_MODEL = 'gemini-3.8-flash-tts';

function playPcmBase64Audio(base64Data: string, mimeType = ''): Promise<void> {
  return new Promise((resolve, reject) => {
    try {
      const binary = atob(base64Data);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }

      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();

      if (mimeType.includes('wav') || mimeType.includes('mp3') || mimeType.includes('ogg')) {
        ctx.decodeAudioData(
          bytes.buffer.slice(0),
          (buffer) => {
            const source = ctx.createBufferSource();
            source.buffer = buffer;
            source.connect(ctx.destination);
            source.onended = () => {
              void ctx.close();
              resolve();
            };
            source.start();
          },
          (err) => {
            void ctx.close();
            reject(err);
          }
        );
        return;
      }

      // Raw 16-bit little-endian PCM (24kHz default from Gemini TTS)
      const rateMatch = mimeType.match(/rate=(\d+)/i);
      const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
      const sampleCount = Math.floor(bytes.byteLength / 2);
      const audioBuffer = ctx.createBuffer(1, sampleCount, sampleRate);
      const channelData = audioBuffer.getChannelData(0);
      const view = new DataView(bytes.buffer);
      for (let i = 0; i < sampleCount; i++) {
        channelData[i] = view.getInt16(i * 2, true) / 32768;
      }

      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(ctx.destination);
      source.onended = () => {
        void ctx.close();
        resolve();
      };
      source.start();
    } catch (err) {
      reject(err);
    }
  });
}

export const geminiVoiceProvider: VoiceProvider = {
  id: 'gemini-live',

  resolveVoiceName(requestedVoice?: string | null, fallbackVoice = 'Charon'): string {
    const clean = String(requestedVoice || '').trim();
    if (ALLOWED_GEMINI_VOICE_NAMES.has(clean)) return clean;
    return ALLOWED_GEMINI_VOICE_NAMES.has(fallbackVoice) ? fallbackVoice : 'Charon';
  },

  async previewVoice({ voiceName, sampleText, apiKey }) {
    if (!apiKey || !apiKey.trim()) {
      return { success: false, error: 'Add a Gemini API key in Settings to preview voices.' };
    }

    const safeVoice = this.resolveVoiceName(voiceName);
    const text =
      sampleText?.trim() ||
      `Hey there. I'm using the ${safeVoice} voice, ready whenever you are.`;

    try {
      const ai = new GoogleGenAI({ apiKey: apiKey.trim() });
      const response = await ai.models.generateContent({
        model: DEFAULT_TTS_MODEL,
        contents: text,
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: safeVoice },
            },
          },
        } as any,
      });

      const parts = response?.candidates?.[0]?.content?.parts || [];
      const audioPart = parts.find((p: any) => p?.inlineData?.data);
      if (!audioPart?.inlineData?.data) {
        return { success: false, error: 'No audio returned for voice preview.' };
      }

      await playPcmBase64Audio(audioPart.inlineData.data, audioPart.inlineData.mimeType || 'audio/pcm;rate=24000');
      return { success: true };
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || 'Voice preview failed.',
      };
    }
  },
};
