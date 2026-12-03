/**
 * ═══════════════════════════════════════════════════
 *  WEB SEARCH EXECUTOR
 * ═══════════════════════════════════════════════════
 *
 * Handles web_search tool calls from the Live voice session.
 *
 * Strategy: call Gemini generateContent (non-Live) with { googleSearch: {} }
 * grounding enabled. This avoids the "invalid argument" crash that occurs
 * when { googleSearch: {} } is combined with functionDeclarations in the
 * Live API session config (confirmed Google bug, March 2026 regression).
 */

import { GoogleGenAI } from '@google/genai';
import { SkillExecutor, ToolExecutionContext, ToolExecutionResult } from '../types';

const SEARCH_MODEL = 'gemini-2.5-flash';
const MAX_RESULT_CHARS = 3000;

export const webSearchExecutor: SkillExecutor = {
  execute: async (toolName: string, args: any, context: ToolExecutionContext): Promise<ToolExecutionResult> => {
    const { addLog, apiKey: ctxApiKey, electronAPI } = context;

    if (toolName !== 'web_search') {
      return {
        success: false,
        toolName,
        error: `webSearchExecutor does not handle tool: ${toolName}`,
        errorCode: 'INVALID_ARGS',
        errorCategory: 'permanent',
        retryable: false,
      };
    }

    const { query } = args || {};

    if (!query || typeof query !== 'string' || query.trim().length === 0) {
      return {
        success: false,
        toolName,
        error: 'query parameter is required and must be a non-empty string.',
        errorCode: 'INVALID_ARGS',
        errorCategory: 'permanent',
        retryable: false,
      };
    }

    // Resolve API key — prefer what's already in context, fall back to IPC
    let apiKey = ctxApiKey || '';
    if (!apiKey && electronAPI) {
      try {
        apiKey = await electronAPI.invoke('get-gemini-token');
      } catch (_) {}
    }

    if (!apiKey) {
      return {
        success: false,
        toolName,
        error: 'Gemini API key is not available. Add it in Settings > API to enable web search.',
        errorCode: 'PERMISSION_DENIED',
        errorCategory: 'config',
        retryable: false,
      };
    }

    addLog('info', `🔍 web_search: "${query.slice(0, 80)}"`);

    try {
      const ai = new GoogleGenAI({ apiKey });

      const response = await ai.models.generateContent({
        model: SEARCH_MODEL,
        contents: query,
        config: {
          tools: [{ googleSearch: {} }],
        },
      });

      const text = (response.text || '').trim();

      // Extract source URLs from grounding metadata
      const groundingChunks: any[] =
        (response as any).candidates?.[0]?.groundingMetadata?.groundingChunks || [];

      const sources = groundingChunks
        .filter((chunk: any) => chunk?.web?.uri)
        .slice(0, 5)
        .map((chunk: any) => {
          const title = chunk.web.title ? chunk.web.title.slice(0, 80) : chunk.web.uri;
          return `• ${title}: ${chunk.web.uri}`;
        })
        .join('\n');

      const fullResult = sources
        ? `${text}\n\nSources:\n${sources}`
        : text;

      const truncated = fullResult.length > MAX_RESULT_CHARS
        ? fullResult.slice(0, MAX_RESULT_CHARS) + '\n[...truncated]'
        : fullResult;

      return {
        success: true,
        toolName,
        result: truncated || 'No results found.',
      };

    } catch (err: any) {
      const msg = err?.message || String(err);
      addLog('error', `web_search failed: ${msg}`);
      return {
        success: false,
        toolName,
        error: `Web search failed: ${msg}`,
        errorCode: 'NETWORK_ERROR',
        errorCategory: 'transient',
        retryable: true,
        retrySuggestion: 'The search request failed. Try again with a simpler or shorter query.',
      };
    }
  },
};
