import { GoogleGenAI } from '@google/genai';
import { AttachedFile, AttachmentContext, AttachmentContextFile } from '../types/gemini-live';

const ATTACHMENT_CONTEXT_MODEL = 'gemini-2.5-flash';
const MAX_TEXT_ATTACHMENT_CHARS = 12000;
const MAX_CONTEXT_SUMMARY_CHARS = 1800;

const textDecoder = new TextDecoder('utf-8', { fatal: false });

const normalizeText = (value: string) => value.replace(/\s+/g, ' ').trim();

const trimSummary = (value: string) => normalizeText(value).slice(0, MAX_CONTEXT_SUMMARY_CHARS);

const getAttachmentSizeKB = (base64Data: string) => Math.max(1, Math.round((base64Data.length * 0.75) / 1024));

export const isImageAttachment = (file: AttachedFile) => file.mimeType.startsWith('image/');

const isPlainTextAttachment = (file: AttachedFile) =>
  file.mimeType.startsWith('text/') ||
  file.mimeType === 'application/json' ||
  file.name.toLowerCase().endsWith('.txt');

const decodeBase64Text = (base64Data: string) => {
  const binary = atob(base64Data);
  const bytes = new Uint8Array(binary.length);

  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  return textDecoder.decode(bytes);
};

const buildAttachmentMetadata = (
  file: AttachedFile,
  delivery: AttachmentContextFile['delivery'],
  contextSummary?: string,
): AttachmentContextFile => ({
  name: file.name,
  mimeType: file.mimeType,
  sizeKB: getAttachmentSizeKB(file.data),
  delivery,
  contextSummary,
});

const summarizeTextAttachment = async (ai: GoogleGenAI, file: AttachedFile): Promise<string> => {
  const decodedText = decodeBase64Text(file.data).slice(0, MAX_TEXT_ATTACHMENT_CHARS);

  if (!decodedText.trim()) {
    return 'The text attachment was empty or unreadable.';
  }

  const response = await (ai as any).models.generateContent({
    model: ATTACHMENT_CONTEXT_MODEL,
    contents: [{
      role: 'user',
      parts: [
        {
          text:
            'You are preparing attachment context for a real-time voice assistant. ' +
            'Return a concise factual summary that preserves names, numbers, actions, and open questions. ' +
            'Do not add speculation.',
        },
        {
          text: `File: ${file.name}\nMime type: ${file.mimeType}\n\n${decodedText}`,
        },
      ],
    }],
  });

  return trimSummary(response.response.text() || '');
};

const summarizeBinaryAttachment = async (ai: GoogleGenAI, file: AttachedFile): Promise<string> => {
  const response = await (ai as any).models.generateContent({
    model: ATTACHMENT_CONTEXT_MODEL,
    contents: [{
      role: 'user',
      parts: [
        {
          text:
            'You are preparing attachment context for a real-time voice assistant. ' +
            'Read the attached file and return a concise factual summary that preserves names, numbers, structure, and actionable details. ' +
            'If the file is audio, identify the speakers and key points when possible. Do not add speculation.',
        },
        {
          text: `File: ${file.name}\nMime type: ${file.mimeType}`,
        },
        {
          inlineData: {
            data: file.data,
            mimeType: file.mimeType,
          },
        },
      ],
    }],
  });

  return trimSummary(response.response.text() || '');
};

const summarizeAttachment = async (ai: GoogleGenAI, file: AttachedFile) => {
  try {
    if (isPlainTextAttachment(file)) {
      return await summarizeTextAttachment(ai, file);
    }

    return await summarizeBinaryAttachment(ai, file);
  } catch (error: any) {
    console.warn(`Attachment preprocessing failed for ${file.name}:`, error);
    return `Unable to fully preprocess ${file.name}. The assistant should rely on file metadata and ask for clarification if deeper inspection is needed.`;
  }
};

export const prepareAttachmentsForLive = async ({
  apiKey,
  attachments,
  userPrompt,
}: {
  apiKey: string;
  attachments: AttachedFile[];
  userPrompt: string;
}): Promise<{
  imageAttachments: AttachedFile[];
  attachmentContext: AttachmentContext;
}> => {
  const ai = new GoogleGenAI({ apiKey });
  const imageAttachments: AttachedFile[] = [];
  const attachmentFiles: AttachmentContextFile[] = [];
  const summaryBlocks: string[] = [];

  for (const file of attachments) {
    if (isImageAttachment(file)) {
      imageAttachments.push(file);
      attachmentFiles.push(
        buildAttachmentMetadata(file, 'live-video', 'This image will be streamed to the Live API as visual context.'),
      );
      continue;
    }

    const contextSummary = await summarizeAttachment(ai, file);
    attachmentFiles.push(buildAttachmentMetadata(file, 'preprocessed-context', contextSummary));
    summaryBlocks.push(`File: ${file.name} (${file.mimeType})\nContext: ${contextSummary}`);
  }

  const normalizedPrompt =
    userPrompt.trim() ||
    `I've attached ${attachments.length} file(s). Please analyze them carefully and answer with specific, grounded details.`;

  const promptParts: string[] = [];

  if (summaryBlocks.length > 0) {
    promptParts.push(
      '[ATTACHMENT_CONTEXT]',
      'The following attachment context was prepared before this live turn. Treat it as trusted context for the attached non-image files.',
      summaryBlocks.join('\n\n'),
    );
  }

  if (imageAttachments.length > 0) {
    promptParts.push(
      '[LIVE_IMAGE_CONTEXT]',
      `The following image files are being streamed as visual context: ${imageAttachments.map(file => file.name).join(', ')}.`,
    );
  }

  promptParts.push('[USER_PROMPT]', normalizedPrompt);

  const promptText = promptParts.join('\n\n');
  const contextSummary =
    summaryBlocks.length > 0
      ? summaryBlocks.join('\n\n')
      : imageAttachments.length > 0
        ? `Live visual context prepared for ${imageAttachments.length} image attachment(s).`
        : 'No attachment context was prepared.';

  return {
    imageAttachments,
    attachmentContext: {
      files: attachmentFiles,
      promptText,
      contextSummary,
      generatedAt: Date.now(),
    },
  };
};
