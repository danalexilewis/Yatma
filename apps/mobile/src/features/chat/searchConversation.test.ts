import {
  ChatId,
  DeviceId,
  EventId,
  PERSONAL_THREAD_ID,
  ProjectId,
  TaskId,
  foldEvents,
  type Event,
} from "@yatma/core";
import { describe, expect, it } from "vite-plus/test";

import { searchConversation } from "./searchConversation";

const taskId = TaskId.make("t_AAAAAAA1");
const otherTaskId = TaskId.make("t_AAAAAAA2");
const projectId = ProjectId.make("p_AAAAAAA1");
const otherChat = ChatId.make("c_AAAAAAA2");

function fixture() {
  let sequence = 0;
  function envelope(day: number) {
    return {
      v: 1 as const,
      id: EventId.make(String(++sequence).padStart(26, "0")),
      at: `2026-11-${String(day).padStart(2, "0")}T12:00:00.000Z`,
      by: { kind: "user" as const, deviceId: DeviceId.make("search-test") },
    };
  }
  const events: Event[] = [
    { ...envelope(1), type: "project.created", projectId, title: "Kitchen" },
    {
      ...envelope(1),
      type: "task.created",
      taskId,
      projectId,
      title: "Book the dentist",
      notes: "Ask about the crown",
      status: "todo",
      quadrant: null,
      position: "a",
    },
    {
      ...envelope(1),
      type: "task.created",
      taskId: otherTaskId,
      projectId: null,
      title: "Paint the hall",
      notes: "Use the leftover white",
      status: "done",
      quadrant: null,
      position: "b",
    },
    { ...envelope(2), type: "chat.created", chatId: PERSONAL_THREAD_ID, projectId: null },
    {
      ...envelope(3),
      type: "chat.message",
      chatId: PERSONAL_THREAD_ID,
      messageId: "earlier",
      role: "user",
      text: "Can we book the dentist after school?",
    },
    {
      ...envelope(4),
      type: "chat.message",
      chatId: PERSONAL_THREAD_ID,
      messageId: "later",
      role: "assistant",
      text: "Thursday still has room for the dentist.",
    },
    {
      ...envelope(5),
      type: "chat.created",
      chatId: otherChat,
      projectId: null,
      title: "Dentist follow-up",
    },
    {
      ...envelope(6),
      type: "chat.message",
      chatId: otherChat,
      messageId: "note",
      role: "user",
      text: "Bring the referral letter.",
    },
  ];
  return foldEvents(events);
}

describe("conversation search", () => {
  it("finds tasks and messages, with newer conversation matches first", () => {
    const results = searchConversation(fixture(), "dentist");
    expect(results.tasks.map((hit) => hit.taskId)).toEqual([taskId]);
    expect(results.tasks[0]).toMatchObject({
      title: "Book the dentist",
      context: "To do · Kitchen",
    });
    expect(results.messages.map((hit) => hit.messageId)).toEqual(["note", "later", "earlier"]);
    expect(results.messages[0]).toMatchObject({
      chatId: otherChat,
      chatTitle: "Dentist follow-up",
      snippet: "Dentist follow-up",
    });
  });

  it("requires every word and can match a task from its notes", () => {
    const state = fixture();
    expect(searchConversation(state, "dentist thursday").messages.map((hit) => hit.messageId)).toEqual([
      "later",
    ]);
    expect(searchConversation(state, "crown").tasks).toEqual([
      expect.objectContaining({
        taskId,
        context: expect.stringContaining("Ask about the crown"),
      }),
    ]);
    expect(searchConversation(state, "missing-word").tasks).toEqual([]);
    expect(searchConversation(state, "missing-word").messages).toEqual([]);
    expect(searchConversation(state, "   ").messages).toEqual([]);
  });

  it("links a title match to the latest message when the body does not contain the words", () => {
    const state = fixture();
    const results = searchConversation(state, "follow-up");
    expect(results.messages).toEqual([
      expect.objectContaining({
        chatId: otherChat,
        messageId: "note",
        snippet: "Dentist follow-up",
      }),
    ]);
  });
});
