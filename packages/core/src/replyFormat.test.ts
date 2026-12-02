import { describe, expect, it } from "vite-plus/test";

import { splitAssistantReply } from "./replyFormat.ts";

describe("assistant reply format", () => {
  it("keeps a reply that does not offer a choice", () => {
    expect(splitAssistantReply("## Plan\n\n- **Cook** for an hour")).toEqual({
      body: "## Plan\n\n- **Cook** for an hour",
      followups: [],
    });
  });

  it("lifts a completed followups fence into selectable questions", () => {
    const text = [
      "Two ways to use the afternoon.",
      "",
      "```followups",
      "- Schedule cook for this afternoon?",
      "2. Leave the list as it is?",
      "```",
    ].join("\n");
    expect(splitAssistantReply(text)).toEqual({
      body: "Two ways to use the afternoon.",
      followups: ["Schedule cook for this afternoon?", "Leave the list as it is?"],
    });
  });

  it("hides an unfinished fence while the reply is still arriving", () => {
    expect(splitAssistantReply("Here is the plan.\n```followups\nSchedule cook")).toEqual({
      body: "Here is the plan.",
      followups: [],
    });
  });
});
