import { describe, expect, it } from "vite-plus/test";

import { GROK_BOT_HANDOFF_PROMPT, grokBotHandoffUrl } from "./grokBotLink";

describe("Grok Bot handoff link", () => {
  it("uses the documented prompt route with generic, encoded text", () => {
    const url = grokBotHandoffUrl();
    expect(url).toBe(
      `grokbot://app/v1/prompt?text=${encodeURIComponent(GROK_BOT_HANDOFF_PROMPT)}`,
    );
    expect(url).toMatch(/^grokbot:\/\/app\/v1\/prompt\?text=/);
    expect(url).not.toContain("taskId");
    expect(url).not.toContain("notes");
  });

  it("stays within Grok Bot's 1,000-character prompt limit", () => {
    expect(GROK_BOT_HANDOFF_PROMPT.length).toBeLessThanOrEqual(1_000);
  });
});
