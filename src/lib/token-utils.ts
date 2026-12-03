import { getEncoding } from 'js-tiktoken';

// Professional Tokenizer setup (cl100k_base is used by GPT-4 and Claude also has similar density)
const encoding = getEncoding('cl100k_base');

/**
 * Counts the approximate number of tokens in a text string.
 */
export const countTokens = (text: string): number => {
  if (!text) return 0;
  try {
    return encoding.encode(text).length;
  } catch (e) {
    // Fallback if encoding fails (roughly 4 characters per token)
    return Math.ceil(text.length / 4);
  }
};

/**
 * Prunes conversation history based on a token budget using a Sliding Window.
 * Keeps system prompt and latest messages.
 */
export const pruneHistoryByTokens = (
  messages: any[], 
  tokenLimit: number,
  systemInstruction: string = ''
): any[] => {
  const systemTokens = countTokens(systemInstruction);
  let currentUsage = systemTokens;
  const pruned: any[] = [];

  // Iterate backwards (latest messages first)
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    const text = msg.text || (Array.isArray(msg.content) ? JSON.stringify(msg.content) : msg.content || '');
    const msgTokens = countTokens(text);

    // If adding this message exceeds the budget, we stop
    if (currentUsage + msgTokens > tokenLimit) {
      console.log(`[TokenEngine] Budget full. Pruned ${i + 1} older messages.`);
      break;
    }

    currentUsage += msgTokens;
    pruned.unshift(msg); // Add to front to keep chronological order
  }

  return pruned;
};
