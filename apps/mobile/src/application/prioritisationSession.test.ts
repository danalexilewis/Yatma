import {
  DeviceId,
  EventId,
  PERSONAL_THREAD_ID,
  TaskId,
  emptyFolded,
  foldEvents,
  parsePrioritisationMessage,
  planBatch,
  stampBatch,
  type BatchCommand,
  type FoldedEntities,
} from "@yatma/core";
import * as Result from "effect/Result";
import { describe, expect, it } from "vite-plus/test";

import {
  applyCardPick,
  approveAndStartPrioritisation,
  closePrioritisation,
  startPrioritisation,
} from "./prioritisationSession";
import type { ThreadCaptureStore } from "./threadCapture";

function fixtureStore() {
  let folded: FoldedEntities = emptyFolded();
  let sequence = 0;
  const actor = { kind: "user" as const, deviceId: DeviceId.make("prio-mobile") };
  const store: ThreadCaptureStore = {
    get state() {
      return { folded };
    },
    executeLocalCommands: async (commands, context) => {
      const plan = planBatch(folded, commands, {
        actor,
        now: "2026-12-02T00:00:00.000Z",
        ...context,
      });
      if (Result.isFailure(plan)) throw new Error(plan.failure.message);
      const stamped = stampBatch(plan.success.drafts, {
        now: "2026-12-02T00:00:00.000Z",
        observedMaxAt: folded.events.at(-1)?.at ?? null,
        eventIds: plan.success.drafts.map(() => EventId.make(String(++sequence).padStart(26, "0"))),
      });
      if (Result.isFailure(stamped)) throw new Error(stamped.failure.message);
      folded = foldEvents([...folded.events, ...stamped.success]);
    },
  };
  return store;
}

const A = TaskId.make("t_AAAAAAA1");
const B = TaskId.make("t_AAAAAAA2");

describe("local prioritisation commands", () => {
  it("opens Eisenhower without a model turn and freezes counts on Done", async () => {
    const store = fixtureStore();
    await store.executeLocalCommands([
      { type: "task.create", taskId: A, input: { title: "One" } },
      { type: "task.create", taskId: B, input: { title: "Two" } },
    ] satisfies BatchCommand[]);
    const opened = await startPrioritisation(store, { method: "eisenhower", messageId: "prio-1" });
    expect(opened.kind).toBe("open");
    await store.executeLocalCommands([
      { type: "task.update", input: { taskId: A, quadrant: "do" } },
    ]);
    await closePrioritisation(store, "prio-1");
    const message = store.state.folded.chats.get(PERSONAL_THREAD_ID)?.messages.find(
      (entry) => entry.id === "prio-1",
    );
    expect(parsePrioritisationMessage(message?.text ?? "").session).toMatchObject({
      status: "closed",
      changed: 1,
    });
  });

  it("keeps an unapproved slash on device until Approve and start", async () => {
    const store = fixtureStore();
    await store.executeLocalCommands([
      { type: "task.create", taskId: A, input: { title: "One" } },
      { type: "preferences.update", set: { approvedPrioritisationMethods: ["rank"] } },
    ]);
    const blocked = await startPrioritisation(store, {
      method: "eisenhower",
      messageId: "prio-2",
    });
    expect(blocked.kind).toBe("needs_approval");
    await approveAndStartPrioritisation(store, { method: "eisenhower", messageId: "prio-2" });
    expect(
      parsePrioritisationMessage(
        store.state.folded.chats.get(PERSONAL_THREAD_ID)?.messages.find(
          (entry) => entry.id === "prio-2",
        )?.text ?? "",
      ).session,
    ).toMatchObject({ status: "open", method: "eisenhower" });
    expect(store.state.folded.stackPreferences.get("default")?.approvedPrioritisationMethods).toEqual(
      ["rank", "eisenhower"],
    );
  });

  it("writes position when a card pick inserts a winner", async () => {
    const store = fixtureStore();
    await store.executeLocalCommands([
      { type: "task.create", taskId: A, input: { title: "One" } },
      { type: "task.create", taskId: B, input: { title: "Two" } },
    ]);
    await startPrioritisation(store, { method: "cards", messageId: "prio-3" });
    await applyCardPick(store, { messageId: "prio-3", winner: B, strength: 1 });
    const session = parsePrioritisationMessage(
      store.state.folded.chats.get(PERSONAL_THREAD_ID)?.messages.find(
        (entry) => entry.id === "prio-3",
      )?.text ?? "",
    ).session;
    expect(session).toMatchObject({ status: "open", method: "cards" });
    if (session?.status !== "open") return;
    expect(session.ranked).toEqual([B, A]);
    const first = store.state.folded.tasks.get(B)?.position;
    const second = store.state.folded.tasks.get(A)?.position;
    expect(first && second ? first < second : false).toBe(true);
  });
});
