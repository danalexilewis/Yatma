import {
  BatchId,
  reviewItemId,
  selectTaskUpdates,
  TaskId,
  emptyFolded,
  foldEvents,
  type BatchCommand,
  type Event,
} from "@yatma/core";
import { describe, expect, it } from "vite-plus/test";
import { createLocalMutationWriter, localUserActor } from "./mutations";
import { decideReview, linkReviewTask } from "./review";

function harness() {
  let folded = emptyFolded();
  let fail = false;
  const writer = createLocalMutationWriter({
    readSnapshot: async () => ({
      folded,
      deviceId: "review-test",
      lastSeenAt: folded.events.at(-1)?.at ?? null,
    }),
    commitBatch: async (events) => {
      if (fail) throw new Error("storage unavailable");
      folded = foldEvents([...folded.events, ...events]);
      return folded;
    },
    publish: (next) => {
      folded = next;
    },
    sessionGeneration: () => 0,
    now: () => "2026-11-11T08:00:00.000Z",
  });
  const store = {
    get state() {
      return { folded };
    },
    executeLocalCommands: (
      commands: readonly BatchCommand[],
      context?: { readonly batchId?: BatchId },
    ) => writer.execute(commands, localUserActor("review-test"), context),
  };
  return {
    store,
    undo: (batchId: string, events: readonly Event[]) =>
      writer.executeUndo(
        BatchId.make(batchId),
        events,
        localUserActor("review-test"),
        "Undo review choice",
      ),
    set fail(value: boolean) {
      fail = value;
    },
  };
}
const id = reviewItemId("gmail", "mail:1");
const receive: BatchCommand = {
  type: "review.receive",
  input: {
    id,
    taskId: null,
    source: "gmail",
    sourceId: "mail:1",
    sourceRevision: "1",
    title: "Client request",
    sourceUrl: "https://mail.google.com/mail/u/0/#inbox/1",
    receivedAt: "2026-11-11T07:00:00.000Z",
  },
};
const decision = {
  disposition: "today" as const,
  reason: "Unblock the client",
  revisitOn: null,
  date: "2026-11-11",
  timezone: "Pacific/Auckland",
};

describe("local review choices", () => {
  it("persists a linked task, daily selection, decision and receipt in one transaction", async () => {
    const h = harness();
    await h.store.executeLocalCommands([receive]);
    const item = h.store.state.folded.reviewItems.get(id)!;
    h.fail = true;
    await expect(decideReview(h.store, item, decision)).rejects.toThrow(
      "Local changes could not be saved",
    );
    expect(h.store.state.folded.tasks.size).toBe(0);
    expect(h.store.state.folded.dayEntries.size).toBe(0);
    expect(h.store.state.folded.reviewItems.get(id)?.disposition).toBe("pending");
    h.fail = false;
    const result = await decideReview(h.store, item, decision);
    const linked = h.store.state.folded.reviewItems.get(id)!;
    expect(linked.taskId).not.toBeNull();
    expect(selectTaskUpdates(h.store.state.folded.reviewItems, linked.taskId!)).toEqual([linked]);
    expect(linked.disposition).toBe("today");
    expect(
      [...h.store.state.folded.dayEntries.values()].filter(
        (entry) => entry.taskId === linked.taskId,
      ),
    ).toHaveLength(1);
    expect([...h.store.state.folded.chats.values()][0]?.messages).toHaveLength(1);
    expect(foldEvents(h.store.state.folded.events).reviewItems.get(id)).toEqual(linked);
    await h.undo(result.batchId, result.events);
    expect(h.store.state.folded.reviewItems.get(id)).toMatchObject({
      taskId: null,
      disposition: "pending",
    });
    expect([...h.store.state.folded.tasks.values()].every((task) => task.deletedAt !== null)).toBe(
      true,
    );
    expect(
      [...h.store.state.folded.dayEntries.values()].every((entry) => entry.status === "removed"),
    ).toBe(true);
  });
  it("links one update without changing the task, day or conversation and supports undo", async () => {
    const h = harness();
    const taskId = TaskId.make("t_ABCDEFGH");
    await h.store.executeLocalCommands([
      {
        type: "task.create",
        taskId,
        input: { title: "Existing work", scheduledDate: decision.date },
      },
      receive,
    ]);
    const before = h.store.state.folded;
    const item = before.reviewItems.get(id)!;
    const result = await linkReviewTask(h.store, item, taskId);
    await h.store.executeLocalCommands([receive]);
    const after = h.store.state.folded;
    expect(selectTaskUpdates(after.reviewItems, taskId)).toEqual([
      expect.objectContaining({ id, taskId, sourceUrl: item.sourceUrl }),
    ]);
    expect(after.tasks).toEqual(before.tasks);
    expect(after.days).toEqual(before.days);
    expect(after.dayEntries).toEqual(before.dayEntries);
    expect(after.chats).toEqual(before.chats);
    await expect(linkReviewTask(h.store, item, taskId)).rejects.toThrow("changed");
    await h.undo(result.batchId, result.events);
    expect(selectTaskUpdates(h.store.state.folded.reviewItems, taskId)).toEqual([]);
  });
  it("shows only the current account's linked messages, newest first, until dismissed", async () => {
    const h = harness();
    const taskId = TaskId.make("t_ABCDEFGH");
    const second = reviewItemId("gmail", "mail:2");
    await h.store.executeLocalCommands([
      { type: "task.create", taskId, input: { title: "Quote" } },
      { ...receive, input: { ...receive.input, taskId } },
      {
        ...receive,
        input: {
          ...receive.input,
          taskId,
          sourceId: "mail:2",
          id: second,
          receivedAt: "2026-12-15T00:00:00.000Z",
        },
      },
    ]);
    expect(
      selectTaskUpdates(h.store.state.folded.reviewItems, taskId).map((item) => item.id),
    ).toEqual([second, id]);
    expect(selectTaskUpdates(harness().store.state.folded.reviewItems, taskId)).toEqual([]);
    await h.store.executeLocalCommands([
      {
        type: "review.decide",
        input: {
          id: second,
          disposition: "dismissed",
          reason: "Resolved",
          revisitOn: null,
        },
      },
    ]);
    expect(
      selectTaskUpdates(h.store.state.folded.reviewItems, taskId).map((item) => item.id),
    ).toEqual([id]);
  });

  it("leaves a newer message available for review after a stale selection", async () => {
    const h = harness();
    const taskId = TaskId.make("t_ABCDEFGH");
    await h.store.executeLocalCommands([
      { type: "task.create", taskId, input: { title: "Work" } },
      receive,
    ]);
    const item = h.store.state.folded.reviewItems.get(id)!;
    await h.store.executeLocalCommands([
      { ...receive, input: { ...receive.input, sourceRevision: "2" } },
    ]);
    await expect(linkReviewTask(h.store, item, taskId)).rejects.toThrow("changed");
    expect(h.store.state.folded.reviewItems.get(id)).toMatchObject({
      taskId: null,
      disposition: "pending",
    });
  });
  it("retains a dated deferral without creating work and rejects a stale choice", async () => {
    const h = harness();
    await h.store.executeLocalCommands([receive]);
    const item = h.store.state.folded.reviewItems.get(id)!;
    await decideReview(h.store, item, {
      ...decision,
      disposition: "later",
      reason: "Wait for the brief",
      revisitOn: "2026-11-13",
    });
    expect(h.store.state.folded.tasks.size).toBe(0);
    expect(h.store.state.folded.dayEntries.size).toBe(0);
    await expect(decideReview(h.store, item, decision)).rejects.toThrow("changed");
  });
  it("does not choose a completed linked task or silently remove an existing daily commitment", async () => {
    const h = harness();
    const taskId = TaskId.make("t_ABCDEFGH");
    await h.store.executeLocalCommands([
      { type: "task.create", taskId, input: { title: "Client request" } },
      { ...receive, input: { ...receive.input, taskId } },
    ]);
    await decideReview(h.store, h.store.state.folded.reviewItems.get(id)!, decision);
    await decideReview(h.store, h.store.state.folded.reviewItems.get(id)!, {
      ...decision,
      disposition: "waiting",
      reason: "Waiting for reply",
    });
    expect(h.store.state.folded.dayEntries.size).toBe(1);
    await h.store.executeLocalCommands([
      { type: "task.update", input: { taskId, status: "done", actualMinutes: 15 } },
    ]);
    await expect(
      decideReview(h.store, h.store.state.folded.reviewItems.get(id)!, decision),
    ).rejects.toThrow("no longer available");
  });
});
