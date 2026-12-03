/**
 * Browser AI Agent - Production-Grade Agentic Loop
 * 
 * Features:
 * - Closed-loop feedback (OpenClaw pattern)
 * - Max step protection (prevents infinite loops)
 * - Context pruning (compresses old snapshots to save tokens)
 * - Smart error logging with step tracking
 * - Thinking model support
 */

import { GoogleGenAI, Content, Part, FunctionCall } from '@google/genai';
import { SYSTEM_PROMPT } from './prompts.js';
import { browserToolDeclarations } from './tools/definitions.js';
import { executeTools, ToolResult } from './tools/executor.js';

// ─── Config ──────────────────────────────────────────────────────────────────

const MAX_AGENT_STEPS = 25;           // Max tool-calling loops before force stop
const CONTEXT_PRUNE_THRESHOLD = 40;   // Prune history when messages exceed this
const SNAPSHOT_MAX_AGE = 5;           // Compress snapshots older than N steps

enum ThinkingLevel {
  LOW = "LOW",
  HIGH = "HIGH",
}

// ─── Agent Class ─────────────────────────────────────────────────────────────

export class BrowserAgent {
  private ai: GoogleGenAI;
  private model: string = 'gemini-3-flash-preview';
  private conversationHistory: Content[] = [];
  private isAborted: boolean = false;
  private stepCount: number = 0;
  private totalToolCalls: number = 0;

  constructor(apiKey: string) {
    this.ai = new GoogleGenAI({ apiKey });
  }

  async chat(userMessage: string): Promise<string> {
    this.isAborted = false;
    this.stepCount = 0;

    // Add user message to history
    this.conversationHistory.push({
      role: 'user',
      parts: [{ text: userMessage }],
    });

    console.log(`\n${'━'.repeat(60)}`);
    console.log(`  🧠 AGENT LOOP STARTED`);
    console.log(`  📝 Task: "${userMessage.slice(0, 80)}${userMessage.length > 80 ? '…' : ''}"`);
    console.log(`  📊 History: ${this.conversationHistory.length} messages`);
    console.log(`${'━'.repeat(60)}`);

    let response = await this.callModel();
    let fullResponse = '';

    // ─── Agentic Tool Loop ─────────────────────────────────────────────────
    while (true) {
      this.stepCount++;

      // ── Abort check ──
      if (this.isAborted) {
        console.log('\n  🛑 AGENT ABORTED BY USER');
        fullResponse = '⚠️ Task interrupted by user (ESC pressed). Partial work may have been done.';
        break;
      }

      // ── Max steps check ──
      if (this.stepCount > MAX_AGENT_STEPS) {
        console.log(`\n  ⛔ MAX STEPS (${MAX_AGENT_STEPS}) REACHED — Forcing stop`);
        fullResponse = `⚠️ Task reached maximum step limit (${MAX_AGENT_STEPS}). This usually means the task is too complex. Here's what I accomplished so far:\n${this.summarizeActions()}`;
        break;
      }

      // ── Extract function calls ──
      const functionCalls = this.extractFunctionCalls(response);

      if (functionCalls.length === 0) {
        // No tool calls — extract final text response
        fullResponse = this.extractText(response);
        console.log(`\n  ✅ AGENT FINISHED — Step ${this.stepCount}`);
        break;
      }

      // ── Log step info ──
      console.log(`\n  ┌─────────────────────────────────────`);
      console.log(`  │ 🔄 STEP ${this.stepCount}/${MAX_AGENT_STEPS} — ${functionCalls.length} tool(s)`);
      console.log(`  │ Tools: ${functionCalls.map(fc => fc.name).join(', ')}`);
      console.log(`  └─────────────────────────────────────`);

      // ── Execute tools ──
      const toolResults = await executeTools(
        functionCalls.map((fc) => ({
          name: fc.name || 'unknown',
          args: (fc.args as Record<string, unknown>) || {},
        }))
      );

      this.totalToolCalls += toolResults.length;

      // ── Add model response and tool results to history ──
      this.conversationHistory.push({
        role: 'model',
        parts: response.candidates?.[0]?.content?.parts || [],
      });

      this.conversationHistory.push({
        role: 'user',
        parts: this.formatToolResults(toolResults),
      });

      // ── Context pruning — compress old data to save tokens ──
      if (this.conversationHistory.length > CONTEXT_PRUNE_THRESHOLD) {
        this.pruneContext();
      }

      // ── Call model again with tool results ──
      response = await this.callModel();
    }

    // ── Add final response to history ──
    this.conversationHistory.push({
      role: 'model',
      parts: [{ text: fullResponse }],
    });

    // ── Final status ──
    console.log(`\n${'━'.repeat(60)}`);
    console.log(`  📊 AGENT LOOP COMPLETE`);
    console.log(`  🔢 Steps: ${this.stepCount} | Tools called: ${this.totalToolCalls}`);
    console.log(`  💬 History size: ${this.conversationHistory.length} messages`);
    console.log(`${'━'.repeat(60)}\n`);

    return fullResponse;
  }

  // ─── Model Call ────────────────────────────────────────────────────────────

  private async callModel() {
    console.log(`\n  🧠 Calling Gemini 3 Pro (thinking=HIGH)...`);

    const startTime = Date.now();

    const config = {
      systemInstruction: SYSTEM_PROMPT,
      tools: [
        {
          functionDeclarations: browserToolDeclarations,
        },
      ],
      thinkingConfig: {
        thinkingLevel: ThinkingLevel.HIGH,
      },
    };

    try {
      const response = await this.ai.models.generateContent({
        model: this.model,
        config,
        contents: this.conversationHistory,
      });

      const duration = Date.now() - startTime;
      const parts = response.candidates?.[0]?.content?.parts || [];
      const toolCount = parts.filter((p: any) => p.functionCall).length;
      const hasText = parts.some((p: any) => p.text);

      console.log(`  ⚡ Model responded (${duration}ms) — ${toolCount} tool calls, ${hasText ? 'has text' : 'no text'}`);

      // Log thinking if available
      const thinkingParts = parts.filter((p: any) => p.thought);
      if (thinkingParts.length > 0) {
        const thought = thinkingParts.map((p: any) => p.text || '').join('');
        if (thought.length > 0) {
          console.log(`  💭 Thinking: ${thought.slice(0, 150)}${thought.length > 150 ? '…' : ''}`);
        }
      }

      return response;
    } catch (error) {
      const duration = Date.now() - startTime;
      console.error(`  ❌ Model call FAILED (${duration}ms): ${(error as Error).message.split('\n')[0]}`);
      throw error;
    }
  }

  // ─── Extract Function Calls ────────────────────────────────────────────────

  private extractFunctionCalls(response: any): FunctionCall[] {
    const parts = response.candidates?.[0]?.content?.parts || [];
    const functionCalls: FunctionCall[] = [];

    for (const part of parts) {
      if (part.functionCall) {
        functionCalls.push(part.functionCall);
      }
    }

    return functionCalls;
  }

  // ─── Extract Text Response ─────────────────────────────────────────────────

  private extractText(response: any): string {
    const parts = response.candidates?.[0]?.content?.parts || [];
    let text = '';

    for (const part of parts) {
      // Skip thinking parts, only get actual response text
      if (part.text && !part.thought) {
        text += part.text;
      }
    }

    return text || 'Task completed. (No text response generated)';
  }

  // ─── Format Tool Results ───────────────────────────────────────────────────

  private formatToolResults(results: ToolResult[]): Part[] {
    return results.map((r) => ({
      functionResponse: {
        name: r.name,
        response: { result: r.result },
      },
    }));
  }

  // ─── Context Pruning — Compress Old Snapshots ──────────────────────────────

  private pruneContext(): void {
    console.log('\n  🗜️ PRUNING CONTEXT — Compressing old snapshots to save tokens...');

    const beforeCount = this.conversationHistory.length;
    let compressedCount = 0;

    // Walk through history and compress verbose tool results
    for (let i = 0; i < this.conversationHistory.length - SNAPSHOT_MAX_AGE * 2; i++) {
      const msg = this.conversationHistory[i];
      if (msg.role !== 'user') continue;

      for (const part of msg.parts || []) {
        const funcResponse = (part as any).functionResponse;
        if (!funcResponse) continue;

        const result = funcResponse.response?.result;
        if (typeof result !== 'string') continue;

        // Compress snapshot results (they're the biggest token consumers)
        if (funcResponse.name === 'snapshot' && result.length > 200) {
          const lines = result.split('\n');
          const elemCount = lines.filter((l: string) => l.match(/^\s*\[\d+\]/)).length;
          funcResponse.response.result = `[COMPRESSED] Snapshot had ${elemCount} elements. Take a fresh snapshot() for current state.`;
          compressedCount++;
        }

        // Compress extract results
        if (funcResponse.name === 'extract' && result.length > 500) {
          funcResponse.response.result = result.slice(0, 300) + '… [TRUNCATED — original was ' + result.length + ' chars]';
          compressedCount++;
        }

        // Compress screenshot base64 data
        if (funcResponse.name === 'screenshot' && result.includes('[IMAGE_BASE64:')) {
          funcResponse.response.result = '✅ Screenshot was captured. (Base64 data compressed to save context)';
          compressedCount++;
        }
      }
    }

    console.log(`  🗜️ Compressed ${compressedCount} old results | History: ${beforeCount} messages`);
  }

  // ─── Summarize Actions (for max-step timeout) ──────────────────────────────

  private summarizeActions(): string {
    const actions: string[] = [];

    for (const msg of this.conversationHistory) {
      if (msg.role !== 'model') continue;
      for (const part of msg.parts || []) {
        const fc = (part as any).functionCall;
        if (fc) {
          actions.push(`- ${fc.name}(${JSON.stringify(fc.args || {}).slice(0, 60)})`);
        }
      }
    }

    if (actions.length === 0) return 'No actions were taken.';
    return actions.slice(-10).join('\n'); // Last 10 actions
  }

  // ─── Clear History ─────────────────────────────────────────────────────────

  clearHistory(): void {
    this.conversationHistory = [];
    this.totalToolCalls = 0;
    console.log('\n  🗑️ Conversation history cleared. Fresh start!\n');
  }

  // ─── Abort ─────────────────────────────────────────────────────────────────

  abort(): void {
    this.isAborted = true;
  }
}
