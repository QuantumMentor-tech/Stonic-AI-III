import { describe, expect, it } from "vitest";

import { compactMessages, detectLoop } from "../src/agent-backend";

describe("agent helpers", () => {
  it("detects repeated loops", () => {
    const recentActions: string[] = [];
    expect(detectLoop(recentActions, "click:{}", 3)).toBe(false);
    expect(detectLoop(recentActions, "click:{}", 3)).toBe(false);
    expect(detectLoop(recentActions, "click:{}", 3)).toBe(true);
  });

  it("compacts oversized message history", () => {
    const messages = Array.from({ length: 100 }, (_, index) => ({
      role: index === 0 ? "system" : "user",
      content: `message-${index}`
    }));

    compactMessages(messages);
    expect(messages.length).toBeLessThan(100);
    expect(messages.some((message) => String(message.content).includes("Context compacted"))).toBe(true);
  });
});
