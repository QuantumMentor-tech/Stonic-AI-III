/**
 * ═══════════════════════════════════════════════════
 *  WEB SEARCH TOOL — Google Search via Gemini Grounding
 * ═══════════════════════════════════════════════════
 *
 * Uses Gemini generateContent (non-Live) with googleSearch grounding.
 * This is the correct workaround because combining { googleSearch: {} }
 * with functionDeclarations directly in the Live API causes an
 * "invalid argument" error (confirmed bug, March 2026 regression).
 */

import { ToolDefinition } from './types';

export const webSearchTools: ToolDefinition[] = [
  {
    name: 'web_search',
    description: 'Search the web for real-time information. Use this for current events, news, stock prices, sports scores, weather, recent releases, factual lookups, or anything that requires up-to-date data from the internet. Returns a summarized answer with sources.',
    parameters: {
      type: 'OBJECT',
      properties: {
        query: {
          type: 'STRING',
          description: 'The search query to look up on the web.'
        }
      },
      required: ['query']
    }
  }
];
