import { describe, expect, it } from "vite-plus/test";

import { parseComposerInput } from "./composerInput";

describe("conversation command boundaries", () => {
  it("recognizes only the complete list command with surrounding whitespace", () => {
    for (const value of ["/list", "/LIST", "  /list  ", "\n/list\n"]) {
      expect(parseComposerInput(value)).toEqual({ kind: "list" });
    }
  });

  it("recognizes /search and keeps the words that follow it", () => {
    expect(parseComposerInput("/search")).toEqual({ kind: "search", query: "" });
    expect(parseComposerInput("  /SEARCH dentist tomorrow  ")).toEqual({
      kind: "search",
      query: "dentist tomorrow",
    });
  });

  it("recognizes complete prioritisation commands", () => {
    expect(parseComposerInput("/eisenhower")).toEqual({
      kind: "prioritise",
      method: "eisenhower",
    });
    expect(parseComposerInput("/CARDS")).toEqual({ kind: "prioritise", method: "cards" });
    expect(parseComposerInput("/rank extra")).toEqual({
      kind: "message",
      text: "/rank extra",
    });
  });

  it("keeps command-looking prose and former capture modes as ordinary LLM messages", () => {
    for (const text of [
      "/lists",
      "Show /list here",
      "/list\nthen prioritize",
      "/searching",
      "/search?",
      "/message Hello",
      "/task Dentist",
      "/project Home",
      "/heading Work",
      "/create-skill",
      "/create-skill keep evenings free",
      "/list?",
      "https://example.test/list",
    ]) {
      expect(parseComposerInput(text)).toEqual({ kind: "message", text });
    }
    expect(parseComposerInput("  Plan my day  ")).toEqual({ kind: "message", text: "Plan my day" });
    expect(parseComposerInput("   ")).toEqual({ kind: "message", text: "" });
  });

  it("recognizes the Today task review scope", () => {
    expect(parseComposerInput("/list today")).toEqual({ kind: "list", today: true });
    expect(parseComposerInput(" /LIST TODAY ")).toEqual({ kind: "list", today: true });
  });
});
