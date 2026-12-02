// @vitest-environment happy-dom
import {
  DeviceId,
  EventId,
  PERSONAL_THREAD_ID,
  TaskId,
  foldEvents,
  type Event,
  type FoldedEntities,
} from "@yatma/core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { ConversationSearch } from "./ConversationSearch";

const openTask = vi.hoisted(() => vi.fn());
const folded = vi.hoisted(() => ({ current: null as FoldedEntities | null }));

vi.mock("react-native", () => vi.importActual<typeof import("react-native")>("react-native-web"));
vi.mock("../../state/atoms", () => ({
  useAppStore: () => ({ state: { folded: folded.current } }),
}));
vi.mock("../task/useTaskNavigation", () => ({
  useTaskNavigation: () => ({ openTask }),
}));

const taskId = TaskId.make("t_AAAAAAA1");

function sample(): FoldedEntities {
  let sequence = 0;
  function envelope(day: number) {
    return {
      v: 1 as const,
      id: EventId.make(String(++sequence).padStart(26, "0")),
      at: `2026-11-${String(day).padStart(2, "0")}T12:00:00.000Z`,
      by: { kind: "user" as const, deviceId: DeviceId.make("search-ui") },
    };
  }
  const events: Event[] = [
    {
      ...envelope(1),
      type: "task.created",
      taskId,
      projectId: null,
      title: "Book the dentist",
      status: "todo",
      quadrant: null,
      position: "a",
    },
    { ...envelope(2), type: "chat.created", chatId: PERSONAL_THREAD_ID, projectId: null },
    {
      ...envelope(3),
      type: "chat.message",
      chatId: PERSONAL_THREAD_ID,
      messageId: "visit",
      role: "user",
      text: "The dentist can see us Thursday.",
    },
  ];
  return foldEvents(events);
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  folded.current = sample();
  openTask.mockReset();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("search results", () => {
  it("opens a task and a conversation message from the result", async () => {
    const onOpenMessage = vi.fn();
    await act(async () => {
      root.render(
        createElement(ConversationSearch, {
          query: "dentist",
          onClose: () => {},
          onOpenMessage,
        }),
      );
    });
    const task = container.querySelector<HTMLElement>('[aria-label^="Book the dentist"]');
    const message = Array.from(container.querySelectorAll<HTMLElement>('[role="link"]')).find(
      (element) => element.textContent?.includes("Thursday"),
    );
    expect(task).toBeTruthy();
    expect(message).toBeTruthy();
    await act(async () => task!.click());
    expect(openTask).toHaveBeenCalledWith(taskId);
    await act(async () => message!.click());
    expect(onOpenMessage).toHaveBeenCalledWith(
      expect.objectContaining({ chatId: PERSONAL_THREAD_ID, messageId: "visit" }),
    );
  });
});
