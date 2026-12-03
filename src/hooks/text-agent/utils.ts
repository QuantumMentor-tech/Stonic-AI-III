// ── useTextAgent Utilities ────────────────────────────────────────────────────
// Pure utility functions — no React state, no side effects.

import { Message } from '../../types';
import { ToolTrace } from '../../types';

// ── OpenAI Response Parsers ───────────────────────────────────────────────────

export const extractOpenAIText = (response: any): string => {
    // Standard chat/completions format (Moonshot)
    if (response?.choices?.[0]?.message?.content) {
        return response.choices[0].message.content.trim();
    }

    if (typeof response?.output_text === 'string' && response.output_text.trim()) {
        return response.output_text.trim();
    }

    const parts = Array.isArray(response?.output)
        ? response.output.flatMap((item: any) => {
            if (item?.type !== 'message' || !Array.isArray(item?.content)) return [];
            return item.content
                .filter((part: any) => typeof part?.text === 'string')
                .map((part: any) => String(part.text));
        })
        : [];

    return parts.join('\n').trim();
};

export const extractOpenAIReasoning = (response: any): string => {
    // Standard chat/completions format (Moonshot)
    if (response?.choices?.[0]?.message?.reasoning_content) {
        return response.choices[0].message.reasoning_content.trim();
    }

    if (!Array.isArray(response?.output)) return '';

    const summaries = response.output.flatMap((item: any) => {
        if (item?.type !== 'reasoning' || !Array.isArray(item?.summary)) return [];
        return item.summary
            .filter((entry: any) => typeof entry?.text === 'string')
            .map((entry: any) => String(entry.text));
    });

    return summaries.join('\n').trim();
};

export const buildOpenAIInputHistory = (history: Message[], messageText: string, thinkingEnabled: boolean) => {
    const turns = history
        .map((message) => {
            const combinedText = [
                thinkingEnabled && message.thought ? `Reasoning:\n${message.thought}` : '',
                message.text || ''
            ].filter(Boolean).join('\n\n').trim();

            if (!combinedText) return null;

            return {
                role: message.role === 'assistant' ? 'assistant' : 'user',
                content: combinedText
            };
        })
        .filter(Boolean);

    turns.push({
        role: 'user',
        content: messageText
    });

    return turns;
};

export const buildOpenAIReasoningConfig = (thinkingEnabled: boolean) => ({
    effort: thinkingEnabled ? 'high' : 'minimal',
    summary: thinkingEnabled ? 'auto' : undefined
});

const normalizeGeminiModelId = (modelId?: string | null) =>
    String(modelId || '')
        .trim()
        .replace(/^google\//i, '')
        .toLowerCase();

const isGemini25FlashModel = (normalizedModelId: string) =>
    normalizedModelId.includes('gemini-2.5-flash');

const isGemini25ProModel = (normalizedModelId: string) =>
    normalizedModelId.includes('gemini-2.5-pro');

export const buildGeminiThinkingConfig = (modelId: string | undefined, thinkingEnabled: boolean) => {
    const normalizedModelId = normalizeGeminiModelId(modelId);
    const isGemini25 = normalizedModelId.startsWith('gemini-2.5-');

    if (isGemini25) {
        if (!thinkingEnabled) {
            if (isGemini25FlashModel(normalizedModelId)) {
                return { thinkingBudget: 0 };
            }

            if (isGemini25ProModel(normalizedModelId)) {
                return undefined;
            }
        }

        return thinkingEnabled
            ? {
                includeThoughts: true,
                thinkingBudget: -1,
            }
            : undefined;
    }

    return thinkingEnabled
        ? {
            includeThoughts: true,
            thinkingLevel: 'HIGH',
        }
        : undefined;
};

// ── Error Helpers ─────────────────────────────────────────────────────────────

export const isTransientError = (error: any) => {
    const message = String(error?.message || error || '').toLowerCase();
    return (
        message.includes('timed out') ||
        message.includes('timeout') ||
        message.includes('network') ||
        message.includes('econnreset') ||
        message.includes('failed to fetch') ||
        message.includes('429') ||
        message.includes('500') ||
        message.includes('502') ||
        message.includes('503') ||
        message.includes('504') ||
        message.includes('temporarily unavailable') ||
        message.includes('rate limit')
    );
};

export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// ── Async Control ─────────────────────────────────────────────────────────────

export const withTimeout = async <T,>(promiseFactory: () => Promise<T>, timeoutMs: number, label: string): Promise<T> => {
    let timeoutHandle: ReturnType<typeof setTimeout> | null = null;

    try {
        return await Promise.race([
            promiseFactory(),
            new Promise<T>((_, reject) => {
                timeoutHandle = setTimeout(() => {
                    reject(new Error(`${label} timed out after ${Math.round(timeoutMs / 1000)}s`));
                }, timeoutMs);
            })
        ]);
    } finally {
        if (timeoutHandle) clearTimeout(timeoutHandle);
    }
};

export const withRetry = async <T,>(
    operation: () => Promise<T>,
    {
        attempts,
        shouldRetry,
        onRetry,
        baseDelayMs = 1200
    }: {
        attempts: number;
        shouldRetry: (error: any) => boolean;
        onRetry?: (error: any, attempt: number) => void;
        baseDelayMs?: number;
    }
): Promise<T> => {
    let lastError: any;

    for (let attempt = 1; attempt <= attempts; attempt++) {
        try {
            return await operation();
        } catch (error: any) {
            lastError = error;
            const retryable = attempt < attempts && shouldRetry(error);
            if (!retryable) break;

            onRetry?.(error, attempt);
            await sleep(baseDelayMs * attempt);
        }
    }

    throw lastError;
};

// ── Fallback Response Builder ─────────────────────────────────────────────────

export const buildFallbackFinalResponse = (
    executedTools: ToolTrace[],
    lastModelText: string,
    cause: string
) => {
    if (lastModelText.trim()) return lastModelText.trim();

    if (executedTools.length === 0) {
        return `Main process ke darmiyan ruk gaya tha. ${cause}. Dobara try karein ya task ko thora specific kar dein.`;
    }

    const successCount = executedTools.filter(t => t.success).length;
    const failCount = executedTools.length - successCount;
    const totalDuration = executedTools.reduce((sum, t) => sum + t.durationMs, 0);

    const recentOutcomes = executedTools
        .slice(-6)
        .map((tool) => `• **${tool.name}** (${(tool.durationMs / 1000).toFixed(1)}s): ${tool.success ? '✅' : '⚠️'} ${tool.outcome}`)
        .join('\n');

    return [
        `Main ne **${executedTools.length} tools** execute kiye (${successCount} successful, ${failCount} issues) in ${(totalDuration / 1000).toFixed(0)}s.`,
        `${cause}.`,
        '',
        '**Recent tool results:**',
        recentOutcomes,
        '',
        '💡 Agar chaho to main isi point se task ko dobara continue kar sakta hoon — bas "continue" bol do.'
    ].join('\n');
};
