import { expect, it } from "@effect/vitest";
import {
  DeviceId,
  PERSONAL_THREAD_ID,
  TaskId,
  foldEvents,
  needsReview,
  reviewItemId,
  selectTaskUpdates,
  selectMorningSuggestions,
} from "@yatma/core";
import * as Effect from "effect/Effect";

import { readReview } from "../agent/review.ts";
import * as EventStore from "../eventStore.ts";
import * as NodeSqlite from "../testing/nodeSqlite.ts";
import { receiveGmailMessage } from "./intake.ts";
import { makeCommitHub, makeMutationService } from "./mutations.ts";

it.effect("Gmail revisions deduplicate durable intake and preserve a user decision", () =>
  Effect.gen(function* () {
    yield* EventStore.migrate;
    const mutations = makeMutationService(yield* makeCommitHub);
    const message = {
      id: "abc",
      email: "person@example.com",
      subject: "Request",
      sender: "Sender",
      snippet: "Source evidence",
      historyId: "10",
    };
    yield* receiveGmailMessage(message, mutations);
    yield* receiveGmailMessage(message, mutations);
    let folded = yield* EventStore.loadFolded;
    const id = reviewItemId("gmail", "person@example.com:abc");
    expect(folded.reviewItems.size).toBe(1);
    expect(folded.chats.get(PERSONAL_THREAD_ID)?.messages).toHaveLength(1);
    expect(folded.tasks.size).toBe(0);
    expect(folded.dayEntries.size).toBe(0);
    yield* mutations.executeBatch({
      commands: [
        {
          type: "review.decide",
          input: { id, disposition: "later", revisitOn: "2026-12-01", reason: "Review next month" },
        },
      ],
      actor: { kind: "agent", chatId: PERSONAL_THREAD_ID, model: "test" },
      reason: "Review next month",
    });
    yield* receiveGmailMessage(
      { ...message, historyId: "11", snippet: "Updated source evidence" },
      mutations,
    );
    folded = yield* EventStore.loadFolded;
    expect(folded.reviewItems.get(id)?.sourceText).toContain("Updated source evidence");
    expect(folded.reviewItems.get(id)?.disposition).toBe("later");
    expect(folded.chats.get(PERSONAL_THREAD_ID)?.messages).toHaveLength(1);
    const stored = yield* EventStore.getEntity(id);
    expect(stored?.kind).toBe("review");
  }).pipe(Effect.provide(NodeSqlite.layer({ filename: ":memory:" }))),
);

const actor = { kind: "user" as const, deviceId: DeviceId.make("gmail-test") };
const taskId = TaskId.make("t_GMA11001");
const anchor = {
  id: "anchor",
  email: "owner@example.com",
  subject: "Question",
  snippet: "Original message",
  sender: "Sender",
  historyId: "10",
  threadId: "abc",
  internalDate: "999",
};
const reply = { ...anchor, id: "reply", internalDate: "1000" };
const enabled = { matchThreads: true };
function itemId(message: typeof anchor) {
  return reviewItemId("gmail", `${message.email}:${message.id}`);
}
const setup = Effect.fn("IntakeTest.setup")(function* (agent = false) {
  yield* EventStore.migrate;
  const mutations = makeMutationService(yield* makeCommitHub);
  yield* receiveGmailMessage(anchor, mutations);
  yield* mutations.executeBatch({
    actor,
    commands: [{ type: "task.create", taskId, input: { title: "Existing work" } }],
  });
  yield* mutations.executeBatch({
    actor: agent ? { kind: "agent", model: "test", chatId: PERSONAL_THREAD_ID } : actor,
    reason: "Link to task",
    commands: [{ type: "review.link", id: itemId(anchor), taskId }],
  });
  return mutations;
});

it.effect("only newer replies on a confirmed thread interrupt a two-week wait", () =>
  Effect.gen(function* () {
    const mutations = yield* setup();
    yield* mutations.executeBatch({
      actor,
      commands: [
        {
          type: "task.update",
          input: { taskId, replyFollowUp: { since: 1001, followUpOn: "2026-12-28" } },
        },
      ],
    });
    yield* receiveGmailMessage(reply, mutations, enabled);
    expect(selectMorningSuggestions(yield* EventStore.loadFolded, "2026-12-15")).toEqual([]);
    yield* receiveGmailMessage({ ...reply, id: "later", internalDate: "1002" }, mutations, enabled);
    yield* receiveGmailMessage(
      { ...reply, id: "latest", internalDate: "1003" },
      mutations,
      enabled,
    );
    const state = yield* EventStore.loadFolded;
    const suggestions = selectMorningSuggestions(state, "2026-12-15");
    expect(suggestions).toHaveLength(1);
    expect(suggestions[0]).toMatchObject({ id: taskId, signal: "reply", messages: 2 });
    expect(state.tasks.size).toBe(1);
    expect(state.dayEntries.size).toBe(0);
  }).pipe(Effect.provide(NodeSqlite.layer({ filename: ":memory:" }))),
);

it.effect("links a later message once and syncs the update without a generic receipt", () =>
  Effect.gen(function* () {
    const mutations = yield* setup();
    const before = yield* EventStore.eventsAfter(0);
    const writes = yield* Effect.all(
      [
        receiveGmailMessage(reply, mutations, enabled),
        receiveGmailMessage(reply, mutations, enabled),
      ],
      { concurrency: "unbounded" },
    );
    expect(writes.flatMap((write) => write.events.map((event) => event.type))).toEqual([
      "review.received",
    ]);
    yield* receiveGmailMessage(
      { ...reply, historyId: "11", snippet: "Revised" },
      mutations,
      enabled,
    );
    const catchup = yield* EventStore.eventsAfter(before.after);
    const client = foldEvents([...before.events, ...catchup.events]);
    const update = client.reviewItems.get(itemId(reply))!;
    expect(update).toMatchObject({
      taskId,
      gmailMatched: true,
      gmailThreadId: "abc",
      gmailInternalDate: "1000",
    });
    expect(update.sourceText).toContain("Revised");
    expect(needsReview(update, "2026-12-01")).toBe(false);
    expect((yield* readReview({ disposition: "pending" })).items.map((item) => item.id)).toEqual([
      itemId(anchor),
    ]);
    expect(selectTaskUpdates(client.reviewItems, taskId)).toHaveLength(2);
    expect(client.chats.get(PERSONAL_THREAD_ID)?.messages).toHaveLength(1);
    expect(client.tasks).toEqual(foldEvents(before.events).tasks);
    expect(client.dayEntries.size).toBe(0);
  }).pipe(Effect.provide(NodeSqlite.layer({ filename: ":memory:" }))),
);

it.effect(
  "keeps disabled, unrelated, older, equal-time and different-mailbox imports in review",
  () =>
    Effect.gen(function* () {
      const mutations = yield* setup();
      yield* receiveGmailMessage(reply, mutations);
      yield* receiveGmailMessage({ ...reply, historyId: "12" }, mutations, enabled);
      const others = [
        { ...reply, id: "different", threadId: "xyz" },
        { ...reply, id: "older", internalDate: "998" },
        { ...reply, id: "equal", internalDate: "999" },
        { ...reply, email: "another@example.com" },
      ];
      for (const message of others) yield* receiveGmailMessage(message, mutations, enabled);
      const state = yield* EventStore.loadFolded;
      for (const message of [reply, ...others]) {
        const item = state.reviewItems.get(itemId(message))!;
        expect(item.taskId).toBeNull();
        expect(needsReview(item, "2026-12-01")).toBe(true);
      }
      expect(state.chats.get(PERSONAL_THREAD_ID)?.messages).toHaveLength(6);
    }).pipe(Effect.provide(NodeSqlite.layer({ filename: ":memory:" }))),
);

for (const scenario of ["deleted", "ambiguous", "agent-linked", "dismissed"] as const) {
  it.effect(`does not follow a ${scenario} binding`, () =>
    Effect.gen(function* () {
      const mutations = yield* setup(scenario === "agent-linked");
      if (scenario === "deleted") {
        yield* mutations.executeBatch({
          actor,
          commands: [{ type: "task.update", input: { taskId, deleted: true } }],
        });
      } else if (scenario === "ambiguous") {
        const other = { ...anchor, id: "other" };
        const second = TaskId.make("t_GMA11002");
        yield* receiveGmailMessage(other, mutations);
        yield* mutations.executeBatch({
          actor,
          commands: [
            { type: "task.create", taskId: second, input: { title: "Different task" } },
            { type: "review.link", id: itemId(other), taskId: second },
          ],
        });
      } else if (scenario === "dismissed") {
        yield* mutations.executeBatch({
          actor,
          commands: [
            {
              type: "review.decide",
              input: {
                id: itemId(anchor),
                disposition: "dismissed",
                reason: "Ignore",
                revisitOn: null,
              },
            },
          ],
        });
      }
      yield* receiveGmailMessage(reply, mutations, enabled);
      expect((yield* EventStore.loadFolded).reviewItems.get(itemId(reply))?.taskId).toBeNull();
    }).pipe(Effect.provide(NodeSqlite.layer({ filename: ":memory:" }))),
  );
}

it.effect("never promotes an automatic reply into a replacement for a dismissed anchor", () =>
  Effect.gen(function* () {
    const mutations = yield* setup();
    yield* receiveGmailMessage(reply, mutations, enabled);
    yield* mutations.executeBatch({
      actor,
      commands: [
        {
          type: "review.decide",
          input: {
            id: itemId(anchor),
            disposition: "dismissed",
            reason: "Ignore",
            revisitOn: null,
          },
        },
      ],
    });
    const next = { ...reply, id: "another", internalDate: "1001" };
    yield* receiveGmailMessage(next, mutations, enabled);
    const state = yield* EventStore.loadFolded;
    expect(state.reviewItems.get(itemId(reply))?.taskId).toEqual(taskId);
    expect(state.reviewItems.get(itemId(next))?.taskId).toBeNull();
  }).pipe(Effect.provide(NodeSqlite.layer({ filename: ":memory:" }))),
);
