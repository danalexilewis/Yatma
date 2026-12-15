import {
  DeliverableId,
  formatPrioritisationMessage,
  formatRef,
  PERSONAL_THREAD_ID,
  TaskId,
} from "@yatma/core";
import { describe, expect, it } from "vite-plus/test";

import { flattenThreadMessages, parseMessageParts } from "./messageParts";

const ref = "[Task](task:t_AAAAAAA1)";

describe("deterministic message parts", () => {
  it("labels planning requests without rewriting the skill sent to the assistant", () => {
    const message = {
      id: "plan",
      role: "user" as const,
      at: "2026-11-10T00:00:00Z",
      text: "/plan-today",
    };
    const rows = flattenThreadMessages([{ chatId: PERSONAL_THREAD_ID, message }]);
    expect(rows[1]).toMatchObject({ parts: [{ parts: [{ text: "Plan my day" }] }] });
    expect(message.text).toBe("/plan-today");
  });

  it("keeps repeated occurrences, bullets, numbered prefixes and historical commentary", () => {
    const parts = parseMessageParts(
      `Start here\n- ${ref} — Original commentary\n2. ${ref}\n${ref}\nThe ${ref} stays inline.`,
    );
    expect(parts.map((part) => part.kind)).toEqual(["line", "task", "task", "task", "line"]);
    expect(parts[1]).toMatchObject({ prefix: "- ", commentary: "Original commentary" });
    expect(parts[2]).toMatchObject({ prefix: "2. " });
    expect(parts[4]).toMatchObject({
      kind: "line",
      parts: [
        { kind: "text", text: "The " },
        { kind: "ref", ref: { id: "t_AAAAAAA1" } },
        { kind: "text", text: " stays inline." },
      ],
    });
  });

  it("preserves invalid IDs and incomplete refs as plain text until they are complete", () => {
    expect(parseMessageParts("[Task](task:invented)")[0]).toMatchObject({
      kind: "line",
      parts: [{ kind: "text", text: "[Task](task:invented)" }],
    });
    expect(parseMessageParts("[Task](task:t_AAAAAAA1")[0]).toMatchObject({
      kind: "line",
      parts: [{ kind: "text", text: "[Task](task:t_AAAAAAA1" }],
    });
    expect(parseMessageParts(ref)[0]?.kind).toBe("task");
  });

  it("keeps escaped task titles usable in local receipts", () => {
    const text = formatRef("task", "t_AAAAAAA1", "Review [draft] \\ notes");
    expect(parseMessageParts(text)[0]).toMatchObject({
      kind: "task",
      label: "Review [draft] \\ notes",
    });
  });

  it("individually flattens 200 task occurrences using stable unambiguous keys", () => {
    const entry = {
      chatId: PERSONAL_THREAD_ID,
      message: {
        id: "reply",
        role: "assistant" as const,
        at: "2026-11-10T00:00:00Z",
        text: Array.from({ length: 200 }, () => ref).join("\n"),
      },
    };
    const rows = flattenThreadMessages([entry]);
    expect(rows).toHaveLength(201);
    expect(new Set(rows.map((row) => row.key)).size).toBe(201);
    expect(
      flattenThreadMessages([
        { ...entry, message: { ...entry.message, at: "2026-11-11T00:00:00Z" } },
      ]).map((row) => row.key),
    ).toEqual(rows.map((row) => row.key));
  });

  it("renders markdown structure and lifts follow-up questions out of the reply", () => {
    const entry = {
      chatId: PERSONAL_THREAD_ID,
      message: {
        id: "reply",
        role: "assistant" as const,
        at: "2026-11-10T00:00:00Z",
        text: "## Afternoon\n\n- **Cook** for an hour\n\n```followups\nSchedule cook for this afternoon?\nLeave the list as it is?\n```",
      },
    };
    const rows = flattenThreadMessages([entry]);
    const lines = rows.flatMap((row) => (row.kind === "lines" ? row.parts : []));
    const heading = lines.find((part) => part.block === "h2");
    const bullet = lines.find((part) => part.block === "bullet");
    const followups = rows.find((row) => row.kind === "followups");
    expect(heading?.parts ?? []).toEqual([{ kind: "text", text: "Afternoon" }]);
    expect(bullet?.parts ?? []).toEqual([{ kind: "text", text: "**Cook** for an hour" }]);
    expect(followups).toMatchObject({
      questions: ["Schedule cook for this afternoon?", "Leave the list as it is?"],
    });
    expect(
      lines.some((part) =>
        part.parts.some((item) => item.kind === "text" && item.text.includes("followups")),
      ),
    ).toBe(false);
  });

  it("keeps a multiline message in one prose row, including a blank line", () => {
    const rows = flattenThreadMessages([
      {
        chatId: PERSONAL_THREAD_ID,
        message: {
          id: "note",
          role: "user",
          at: "2026-11-10T00:00:00Z",
          text: "One\r\n\r\nTwo",
        },
      },
    ]);
    expect(rows.map((row) => row.kind)).toEqual(["heading", "lines"]);
    expect(rows[1]).toMatchObject({
      kind: "lines",
      parts: [
        { block: "paragraph", parts: [{ kind: "text", text: "One" }] },
        { block: "paragraph", parts: [{ kind: "text", text: "" }] },
        { block: "paragraph", parts: [{ kind: "text", text: "Two" }] },
      ],
    });
  });

  it("keeps project mentions as durable inline refs and rejects invalid project IDs", () => {
    const text = `Discuss ${formatRef("project", "p_AAAAAAA1", "Launch [phase]")} next.`;
    expect(parseMessageParts(text)[0]).toMatchObject({
      kind: "line",
      parts: [
        { kind: "text", text: "Discuss " },
        { kind: "ref", ref: { kind: "project", id: "p_AAAAAAA1", label: "Launch [phase]" } },
        { kind: "text", text: " next." },
      ],
    });
    expect(parseMessageParts("[Missing](project:invented)")[0]).toMatchObject({
      kind: "line",
      parts: [{ kind: "text", text: "[Missing](project:invented)" }],
    });
  });

  it("places deliverable cards under the reply and still flattens messages without them", () => {
    const legacy = flattenThreadMessages([
      {
        chatId: PERSONAL_THREAD_ID,
        message: {
          id: "hello",
          role: "assistant",
          at: "2026-11-10T00:00:00Z",
          text: "Hello",
        },
      },
    ]);
    expect(legacy.map((row) => row.kind)).toEqual(["heading", "lines"]);
    const withCards = flattenThreadMessages([
      {
        chatId: PERSONAL_THREAD_ID,
        message: {
          id: "reply",
          role: "assistant",
          at: "2026-11-10T00:00:00Z",
          text: "Here is the email.\n\n```followups\nSend it now?\n```",
          deliverables: [
            {
              id: DeliverableId.make("d_AAAAAAAA"),
              kind: "copy",
              title: "Follow-up",
              body: "Hi Alex",
            },
            {
              id: DeliverableId.make("d_BBBBBBBB"),
              kind: "file",
              title: "Weekly report",
              filename: "weekly-report.md",
              body: "# Weekly",
            },
          ],
        },
      },
    ]);
    expect(withCards.map((row) => row.kind)).toEqual([
      "heading",
      "lines",
      "deliverable",
      "deliverable",
      "followups",
    ]);
    expect(withCards[2]).toMatchObject({
      kind: "deliverable",
      deliverable: { kind: "copy", body: "Hi Alex" },
    });
    expect(withCards[3]).toMatchObject({
      kind: "deliverable",
      deliverable: { filename: "weekly-report.md" },
    });
  });

  it("lifts a prioritise fence into one interactive row", () => {
    const text = formatPrioritisationMessage("Urgent versus important.", {
      v: 1,
      status: "open",
      method: "eisenhower",
      tasks: [{ id: TaskId.make("t_AAAAAAA1"), baseline: null }],
    });
    const rows = flattenThreadMessages([
      {
        chatId: PERSONAL_THREAD_ID,
        message: {
          id: "prio",
          role: "system",
          at: "2026-12-02T00:00:00Z",
          text,
        },
      },
    ]);
    expect(rows.map((row) => row.kind)).toEqual(["heading", "prioritise"]);
    expect(rows[1]).toMatchObject({
      kind: "prioritise",
      session: { method: "eisenhower", status: "open" },
    });
  });
});
