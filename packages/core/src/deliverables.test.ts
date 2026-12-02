import * as Result from "effect/Result";
import { describe, expect, it } from "vite-plus/test";

import { planBatch, stampBatch, type BatchCommand } from "./batch.ts";
import {
  COPY_DELIVERABLE_EXCERPT,
  FILE_DELIVERABLE_EXCERPT,
  findDeliverable,
  messageDeliverableContext,
  presentDeliverable,
  safeDeliverableFilename,
} from "./deliverables.ts";
import { foldEvents, parseEventLine } from "./fold.ts";
import { ChatId, DeliverableId, DeviceId, EventId } from "./ids.ts";
import type { Chat, ChatDeliverable } from "./schemas.ts";
import type { Event } from "./events.ts";

const actor = { kind: "user" as const, deviceId: DeviceId.make("deliverable-test") };
const chatId = ChatId.make("c_AAAAAAA1");
const copyId = DeliverableId.make("d_AAAAAAAA");
const fileId = DeliverableId.make("d_BBBBBBBB");

function envelope(n: number) {
  return {
    v: 1 as const,
    id: EventId.make(String(n).padStart(26, "0")),
    at: `2026-10-15T00:00:0${n}.000Z`,
    by: actor,
  };
}

function commit(commands: readonly BatchCommand[], events: readonly Event[] = []) {
  const planned = planBatch(foldEvents(events), commands, { actor });
  if (Result.isFailure(planned)) throw new Error(planned.failure.message);
  const stamped = stampBatch(planned.success.drafts, {
    now: "2026-10-15T12:00:00.000Z",
    observedMaxAt: events.at(-1)?.at ?? null,
    eventIds: planned.success.drafts.map((_, index) => envelope(events.length + index + 1).id),
  });
  if (Result.isFailure(stamped)) throw new Error(stamped.failure.message);
  return [...events, ...stamped.success];
}

const email: ChatDeliverable = {
  id: copyId,
  kind: "copy",
  title: "Follow-up to Alex",
  body: "Hi Alex,\n\nCan we meet tomorrow?",
};

const report: ChatDeliverable = {
  id: fileId,
  kind: "file",
  title: "Weekly report",
  filename: "weekly-report.md",
  body: "# Weekly report\n\nShipped the chat cards.",
};

describe("presentDeliverable", () => {
  it("accepts copy text and a safe markdown filename", () => {
    const copy = presentDeliverable(
      { kind: "copy", title: "Email", body: "Please find the notes below." },
      copyId,
    );
    const file = presentDeliverable(
      { kind: "file", title: "Notes", body: "# Notes\n", filename: "meeting-notes.MD" },
      fileId,
    );
    expect(copy).toEqual(
      Result.succeed({
        id: copyId,
        kind: "copy",
        title: "Email",
        body: "Please find the notes below.",
      }),
    );
    expect(file).toEqual(
      Result.succeed({
        id: fileId,
        kind: "file",
        title: "Notes",
        filename: "meeting-notes.md",
        body: "# Notes\n",
      }),
    );
  });

  it("rejects empty, binary, oversized, and unsafe file names", () => {
    function failCode(input: Parameters<typeof presentDeliverable>[0]) {
      const result = presentDeliverable(input);
      if (Result.isSuccess(result)) throw new Error("expected failure");
      return result.failure.code;
    }
    expect(failCode({ kind: "copy", title: "Email", body: "   " })).toBe("invalid_body");
    expect(failCode({ kind: "copy", title: "Email", body: "Hi\0there" })).toBe("invalid_body");
    expect(failCode({ kind: "copy", title: "Email", body: "x".repeat(20_001) })).toBe(
      "invalid_body",
    );
    expect(
      failCode({ kind: "file", title: "Report", body: "Hello", filename: "../secret.md" }),
    ).toBe("invalid_filename");
    expect(
      failCode({ kind: "file", title: "Report", body: "Hello", filename: "reports/weekly.md" }),
    ).toBe("invalid_filename");
    expect(failCode({ kind: "file", title: "Report", body: "Hello", filename: "notes.pdf" })).toBe(
      "invalid_filename",
    );
    expect(safeDeliverableFilename("weekly report.md")).toBeUndefined();
    expect(safeDeliverableFilename("weekly-report.md")).toBe("weekly-report.md");
  });
});

describe("chat deliverable persistence", () => {
  it("folds optional deliverables and keeps legacy messages without them", () => {
    const legacyLine = JSON.stringify({
      ...envelope(1),
      type: "chat.created",
      chatId,
      projectId: null,
    });
    const messageLine = JSON.stringify({
      ...envelope(2),
      type: "chat.message",
      chatId,
      messageId: "hello",
      role: "assistant",
      text: "Hello",
    });
    expect(parseEventLine(legacyLine).ok).toBe(true);
    expect(parseEventLine(messageLine).ok).toBe(true);
    const legacy = foldEvents(commit([
      { type: "chat.create", chatId, input: { projectId: null, title: null } },
      {
        type: "chat.message",
        chatId,
        messageId: "hello",
        role: "assistant",
        text: "Hello",
      },
    ]));
    expect(legacy.chats.get(chatId)?.messages[0]).toMatchObject({
      id: "hello",
      text: "Hello",
    });
    expect(legacy.chats.get(chatId)?.messages[0]?.deliverables).toBeUndefined();

    const withCards = foldEvents(
      commit(
        [
          {
            type: "chat.message",
            chatId,
            messageId: "report",
            role: "assistant",
            text: "Here is the report.",
            deliverables: [email, report],
          },
        ],
        legacy.events,
      ),
    );
    const message = withCards.chats.get(chatId)?.messages.find((entry) => entry.id === "report");
    expect(message?.deliverables).toEqual([email, report]);
    expect(findDeliverable(withCards.chats.values(), copyId)).toEqual(email);
    expect(findDeliverable(withCards.chats.values(), fileId)).toEqual(report);
  });
});

describe("messageDeliverableContext", () => {
  it("includes copy text up to a cap and a file title excerpt", () => {
    const longCopy = "paste me ".repeat(80);
    const longFile = "# Report\n" + "detail ".repeat(80);
    const message: Chat["messages"][number] = {
      id: "reply",
      role: "assistant",
      text: "Ready to send.",
      at: "2026-10-15T12:00:00.000Z",
      deliverables: [
        { id: copyId, kind: "copy", title: "Email", body: longCopy },
        {
          id: fileId,
          kind: "file",
          title: "Weekly report",
          filename: "weekly-report.md",
          body: longFile,
        },
      ],
    };
    const text = messageDeliverableContext(message);
    expect(text.startsWith("Ready to send.")).toBe(true);
    expect(text).toContain(`[copy ${copyId}] Email:`);
    expect(text).toContain(`[file ${fileId}] Weekly report (weekly-report.md):`);
    expect(text).toContain("Use read_deliverable with the id to retrieve the full body.");
    const copyExcerpt = text.split("\n")[1] ?? "";
    expect(copyExcerpt.length).toBeLessThan(longCopy.length);
    expect(copyExcerpt).toContain("…");
    expect(copyExcerpt.length).toBeLessThanOrEqual(COPY_DELIVERABLE_EXCERPT + 40);
    const fileExcerpt = text.split("\n")[2] ?? "";
    expect(fileExcerpt).toContain("…");
    expect(fileExcerpt).not.toContain("\n");
    expect(fileExcerpt.length).toBeLessThan(FILE_DELIVERABLE_EXCERPT + 80);
  });
});
