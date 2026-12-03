/**
 * ═══════════════════════════════════════════════════
 *  AI Agent Utility Functions (Production Grade)
 * ═══════════════════════════════════════════════════
 * 
 * Smart outcome detection using STRUCTURED responses.
 * No more fragile emoji/string pattern matching.
 */

/**
 * Generate a concise summary of a tool's outcome.
 * Used for tool traces and UI display.
 */
export const summarizeToolOutcome = (toolResult: any): string => {
    if (!toolResult) return 'No result returned';

    // Structured response: use result or error directly
    if (typeof toolResult === 'object') {
        if (toolResult.error) return `❌ ${String(toolResult.error).slice(0, 200)}`;
        if (toolResult.result) return String(toolResult.result).slice(0, 200);
    }
    
    return String(
        toolResult?.result ||
        toolResult?.error ||
        toolResult?.message ||
        JSON.stringify(toolResult)
    ).slice(0, 220);
};

/**
 * Determine if a tool response indicates failure.
 * 
 * Priority order:
 * 1. response.success === false (structured)
 * 2. response.error exists (structured)  
 * 3. String pattern matching (legacy fallback)
 */
export const looksLikeToolFailure = (toolResult: any): boolean => {
    if (!toolResult) return true;

    // ─── Structured detection (PREFERRED) ────────
    if (toolResult.success === false) return true;
    if (toolResult.success === true) return false;
    if (toolResult.error && !toolResult.success) return true;

    // ─── Legacy string fallback ──────────────────
    const summary = summarizeToolOutcome(toolResult).toLowerCase();
    return (
        summary.startsWith('error') || 
        summary.startsWith('❌') || 
        summary.includes(' failed') ||
        summary.includes('exception') ||
        summary.includes('crashed')
    );
};

/**
 * Determine if a tool failure is retryable.
 */
export const isRetryableFailure = (toolResult: any): boolean => {
    if (!toolResult) return false;
    
    // Structured response
    if (toolResult.retryable !== undefined) return toolResult.retryable;
    
    // Category-based
    if (toolResult.errorCategory === 'transient' || toolResult.errorCategory === 'timeout') return true;
    if (toolResult.errorCategory === 'permanent' || toolResult.errorCategory === 'config') return false;
    
    // Default: assume retryable for unknown errors
    return true;
};
