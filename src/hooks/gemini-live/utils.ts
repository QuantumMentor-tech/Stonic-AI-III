import { countTokens } from '../../lib/token-utils';
import { Message } from '../../types';
import {
    VOICE_BOOTSTRAP_MEMORY_MAX_TOKENS,
    VOICE_RESTORE_NOTE_MAX_TOKENS,
    VOICE_REPLAY_MAX_MESSAGES,
    VOICE_REPLAY_MAX_TOKENS,
} from './constants';
import { VoiceAssistantMode } from '../../config/voice-assistant-mode';

// useGeminiLive utilities
// Pure utility functions - no React state, no side effects.

/**
 * Recursively sanitizes a JSON schema object for Gemini API compatibility.
 * - Lowercases all 'type' values
 * - Converts 'float' type to 'number'
 */
export const sanitizeSchema = (schema: any): any => {
    if (!schema || typeof schema !== 'object') return schema;
    const newSchema: any = Array.isArray(schema) ? [] : {};
    for (const key in schema) {
        let value = schema[key];
        if (key === 'type' && typeof value === 'string') {
            value = value.toLowerCase();
            if (value === 'float') value = 'number';
        } else if (typeof value === 'object') {
            value = sanitizeSchema(value);
        }
        newSchema[key] = value;
    }
    return newSchema;
};

const REPLAY_EXCLUDED_PREFIXES = [
    '[RECOVERY]',
    '[DELEGATION_COMPLETE]',
    '[SYSTEM_DATA_LOAD]',
    '[Attached ',
];

const normalizeReplayText = (message: Message): string => {
    const rawText = String(message.text || '').trim();
    if (!rawText) return '';
    if (message.isHidden || message.isStreaming) return '';
    if (REPLAY_EXCLUDED_PREFIXES.some((prefix) => rawText.startsWith(prefix))) return '';
    return rawText;
};

export const buildVoiceReplayTurns = (
    messages: Message[],
    options: { maxMessages?: number; maxTokens?: number } = {}
) => {
    const maxMessages = options.maxMessages ?? VOICE_REPLAY_MAX_MESSAGES;
    const maxTokens = options.maxTokens ?? VOICE_REPLAY_MAX_TOKENS;
    const replayTurns: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];
    let usedTokens = 0;

    for (let i = messages.length - 1; i >= 0; i--) {
        const message = messages[i];
        const text = normalizeReplayText(message);
        if (!text) continue;

        const messageTokens = countTokens(text);
        if (replayTurns.length >= maxMessages || usedTokens + messageTokens > maxTokens) {
            break;
        }

        replayTurns.unshift({
            role: message.role === 'assistant' ? 'model' : 'user',
            parts: [{ text }]
        });
        usedTokens += messageTokens;
    }

    return {
        turns: replayTurns,
        tokenCount: usedTokens,
    };
};

const normalizeBootstrapText = (value: string) =>
    String(value || '')
        .replace(/\r\n/g, '\n')
        .replace(/```[\s\S]*?```/g, ' ')
        .replace(/^\s{0,3}#{1,6}\s*/gm, '')
        .replace(/^\s*[-*+]\s+/gm, '')
        .replace(/^\s*\d+\.\s+/gm, '')
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();

const shortenForRestoreLine = (text: string, maxChars = 220) => {
    const normalized = normalizeBootstrapText(text);
    if (normalized.length <= maxChars) return normalized;
    return `${normalized.slice(0, Math.max(80, maxChars - 3)).trim()}...`;
};

const clampTextToTokenBudget = (text: string, maxTokens: number) => {
    if (!text) return '';
    let next = text.trim();
    let attempts = 0;

    while (countTokens(next) > maxTokens && attempts < 6) {
        const currentTokens = countTokens(next);
        const ratio = Math.max(0.35, Math.min(0.95, (maxTokens / currentTokens) * 0.92));
        const targetChars = Math.max(320, Math.floor(next.length * ratio));
        next = next.slice(0, targetChars).trim();
        attempts += 1;
    }

    return next;
};

const buildVoiceMemoryNote = ({
    userProfile,
    bootstrapUser,
    memoryFile,
    mode,
    maxTokens = VOICE_BOOTSTRAP_MEMORY_MAX_TOKENS,
}: {
    userProfile?: any;
    bootstrapUser?: string;
    memoryFile?: string;
    mode: VoiceAssistantMode;
    maxTokens?: number;
}) => {
    const profileSource = normalizeBootstrapText(
        bootstrapUser || (userProfile ? JSON.stringify(userProfile) : '')
    );
    const memorySource = normalizeBootstrapText(memoryFile || '');

    if (!profileSource && !memorySource) {
        return { text: '', tokenCount: 0 };
    }

    const modeLabel = 'unified voice session';
    const sections = [
        'Load this silently as background context for the current fresh voice session.',
        `Session type: ${modeLabel}.`,
        'This is reference context only. It is not a new user request and should not be quoted unless relevant.',
        'USER.md is the primary durable user profile. MEMORY.md is the secondary long-term memory layer.',
        profileSource ? `\nDurable user profile from USER.md:\n${profileSource}` : '',
        memorySource ? `\nSecondary long-term memory from MEMORY.md:\n${memorySource}` : '',
    ].filter(Boolean).join('\n\n');

    const body = clampTextToTokenBudget(sections, maxTokens);
    const text = body ? `[SYSTEM_MEMORY_INJECTION]\n${body}` : '';

    return {
        text,
        tokenCount: text ? countTokens(text) : 0,
    };
};

const buildVoiceConversationRestoreNote = ({
    recentMessages,
    maxTokens = VOICE_RESTORE_NOTE_MAX_TOKENS,
}: {
    recentMessages: Message[];
    maxTokens?: number;
}) => {
    const visibleMessages = recentMessages
        .map((message) => ({
            role: message.role,
            text: normalizeReplayText(message),
        }))
        .filter((message) => Boolean(message.text))
        .slice(-8);

    if (visibleMessages.length === 0) {
        return { text: '', tokenCount: 0 };
    }

    const lines = visibleMessages.map((message, index) => {
        const roleLabel = message.role === 'assistant' ? 'Assistant' : 'User';
        return `${index + 1}. ${roleLabel}: ${shortenForRestoreLine(message.text)}`;
    });

    const body = clampTextToTokenBudget([
        'This is app-restored recent conversation context for the current chat session.',
        'Treat it like authoritative background state for recent-chat recall.',
        'If the user asks what was just discussed, answer from this restored context first.',
        'Use query_memory only for older long-term facts that are not covered here.',
        '\nRestored recent turns:',
        lines.join('\n'),
    ].join('\n\n'), maxTokens);

    const text = body ? `[SESSION_CONTEXT_RESTORE]\n${body}` : '';

    return {
        text,
        tokenCount: text ? countTokens(text) : 0,
    };
};


export const formatRecentHistoryForPrompt = (
    messages: Message[],
    maxMessages = 15,
    maxTokens = 8000
): string => {
    const visible: Array<{ role: string; text: string }> = [];
    for (let i = messages.length - 1; i >= 0; i--) {
        const text = normalizeReplayText(messages[i]);
        if (!text) continue;
        visible.unshift({ role: messages[i].role === 'assistant' ? 'Assistant' : 'User', text });
        if (visible.length >= maxMessages) break;
    }
    if (visible.length === 0) return '';

    const lines = visible.map((m, idx) => `${idx + 1}. ${m.role}: ${m.text.slice(0, 500)}`);
    const raw = lines.join('\n');
    return clampTextToTokenBudget(raw, maxTokens);
};

export const buildVoiceBootstrapTurns = ({
    userProfile,
    bootstrapUser,
    memoryFile,
    recentMessages,
    mode,
    maxMemoryTokens = VOICE_BOOTSTRAP_MEMORY_MAX_TOKENS,
    maxReplayMessages = VOICE_REPLAY_MAX_MESSAGES,
    maxReplayTokens = VOICE_REPLAY_MAX_TOKENS,
}: {
    userProfile?: any;
    bootstrapUser?: string;
    memoryFile?: string;
    recentMessages: Message[];
    mode: VoiceAssistantMode;
    maxMemoryTokens?: number;
    maxReplayMessages?: number;
    maxReplayTokens?: number;
}) => {
    const memoryPayload = buildVoiceMemoryNote({
        userProfile,
        bootstrapUser,
        memoryFile,
        mode,
        maxTokens: maxMemoryTokens,
    });
    const restorePayload = buildVoiceConversationRestoreNote({ recentMessages });

    const replayPayload = buildVoiceReplayTurns(recentMessages, {
        maxMessages: maxReplayMessages,
        maxTokens: maxReplayTokens,
    });

    const turns: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];
    if (memoryPayload.text) {
        turns.push({
            role: 'user',
            parts: [{ text: memoryPayload.text }],
        });
    }
    if (restorePayload.text) {
        turns.push({
            role: 'user',
            parts: [{ text: restorePayload.text }],
        });
    }

    turns.push(...replayPayload.turns);

    return {
        turns,
        tokenCount: memoryPayload.tokenCount + restorePayload.tokenCount + replayPayload.tokenCount,
        memoryTokenCount: memoryPayload.tokenCount,
        restoreTokenCount: restorePayload.tokenCount,
        replayTokenCount: replayPayload.tokenCount,
        replayTurnCount: replayPayload.turns.length,
        hasMemoryNote: Boolean(memoryPayload.text),
        hasRestoreNote: Boolean(restorePayload.text),
    };
};
