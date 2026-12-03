import { describe, expect, it } from "vitest";

import { buildRoleSnapshotFromAriaSnapshot } from "../src/snapshot";

describe("snapshot parser", () => {
  it("adds refs to interactive elements", () => {
    const result = buildRoleSnapshotFromAriaSnapshot(
      `- main\n  - button "Submit"\n  - link "Docs"`,
      { compact: true }
    );

    expect(result.stats.refs).toBe(2);
    expect(result.snapshot).toContain('[ref=e1]');
    expect(result.snapshot).toContain('[ref=e2]');
  });
});
