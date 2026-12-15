import * as Result from "effect/Result";
import { describe, expect, it } from "vite-plus/test";

import { planBatch, stampBatch } from "./batch.ts";
import { emptyFolded, foldEvents } from "./fold.ts";
import { DeviceId, EventId, TaskId } from "./ids.ts";
import {
  applyCardDecision,
  closeSession,
  DEFAULT_APPROVED_METHODS,
  formatClosedSummary,
  formatPrioritisationMessage,
  methodByCommand,
  nextCardPair,
  parsePrioritisationMessage,
  planClosePrioritisation,
  planNeedsApproval,
  planOpenPrioritisation,
  resolvedApprovedMethods,
  sessionResult,
  startCardProgress,
  withApprovedMethod,
  withoutApprovedMethod,
} from "./prioritisation.ts";
import type { Actor, Task } from "./schemas.ts";
import { PERSONAL_THREAD_ID } from "./thread.ts";

const actor: Actor = { kind: "user", deviceId: DeviceId.make("prio-test") };
const A = TaskId.make("t_AAAAAAA1");
const B = TaskId.make("t_AAAAAAA2");
const C = TaskId.make("t_AAAAAAA3");
const D = TaskId.make("t_AAAAAAA4");

function task(
  id: TaskId,
  title: string,
  position: string,
  overrides: Partial<Task> = {},
): Task {
  return {
    id,
    projectId: null,
    title,
    notes: "",
    dueDate: null,
    status: "todo",
    quadrant: null,
    position,
    createdAt: "2026-12-02T00:00:00.000Z",
    createdBy: actor,
    updatedAt: "2026-12-02T00:00:00.000Z",
    completedAt: null,
    deletedAt: null,
    lastReason: null,
    ...overrides,
  };
}

function seed(tasks: readonly Task[]) {
  let folded = emptyFolded();
  const plan = planBatch(
    folded,
    [
      {
        type: "chat.create",
        chatId: PERSONAL_THREAD_ID,
        input: { projectId: null, title: "My thread" },
      },
      ...tasks.map((entry) => ({
        type: "task.create" as const,
        taskId: entry.id,
        input: { title: entry.title, projectId: null },
      })),
    ],
    { actor, now: "2026-12-02T00:00:00.000Z" },
  );
  if (Result.isFailure(plan)) throw new Error(plan.failure.message);
  const stamped = stampBatch(plan.success.drafts, {
    now: "2026-12-02T00:00:00.000Z",
    observedMaxAt: null,
    eventIds: plan.success.drafts.map((_, index) =>
      EventId.make(String(index + 1).padStart(26, "0")),
    ),
  });
  if (Result.isFailure(stamped)) throw new Error(stamped.failure.message);
  folded = foldEvents(stamped.success);
  const updates = tasks.flatMap((entry) => {
    const set: {
      quadrant?: Task["quadrant"];
      priority?: Task["priority"];
    } = {};
    if (entry.quadrant) set.quadrant = entry.quadrant;
    if (entry.priority) set.priority = entry.priority;
    if (Object.keys(set).length === 0) return [];
    return [{ type: "task.update" as const, input: { taskId: entry.id, ...set } }];
  });
  if (updates.length === 0) return folded;
  const updatePlan = planBatch(folded, updates, { actor, now: "2026-12-02T00:00:01.000Z" });
  if (Result.isFailure(updatePlan)) throw new Error(updatePlan.failure.message);
  const updateStamp = stampBatch(updatePlan.success.drafts, {
    now: "2026-12-02T00:00:01.000Z",
    observedMaxAt: folded.events.at(-1)?.at ?? null,
    eventIds: updatePlan.success.drafts.map((_, index) =>
      EventId.make(String(index + 40).padStart(26, "0")),
    ),
  });
  if (Result.isFailure(updateStamp)) throw new Error(updateStamp.failure.message);
  return foldEvents([...folded.events, ...updateStamp.success]);
}

function commit(folded: ReturnType<typeof emptyFolded>, commands: Parameters<typeof planBatch>[1]) {
  const plan = planBatch(folded, commands, { actor, now: "2026-12-02T00:01:00.000Z" });
  if (Result.isFailure(plan)) throw new Error(plan.failure.message);
  const stamped = stampBatch(plan.success.drafts, {
    now: "2026-12-02T00:01:00.000Z",
    observedMaxAt: folded.events.at(-1)?.at ?? null,
    eventIds: plan.success.drafts.map((_, index) =>
      EventId.make(String(index + 80).padStart(26, "0")),
    ),
  });
  if (Result.isFailure(stamped)) throw new Error(stamped.failure.message);
  return foldEvents([...folded.events, ...stamped.success]);
}

describe("prioritisation methods", () => {
  it("maps slash commands and treats a missing preference as every shipped method", () => {
    expect(methodByCommand("/eisenhower")?.id).toBe("eisenhower");
    expect(methodByCommand("/CARDS")?.id).toBe("cards");
    expect(resolvedApprovedMethods(undefined)).toEqual([...DEFAULT_APPROVED_METHODS]);
    expect(withApprovedMethod({ approvedPrioritisationMethods: ["rank"] } as never, "cards")).toEqual(
      ["rank", "cards"],
    );
    expect(withoutApprovedMethod(undefined, "rank")).toEqual([
      "eisenhower",
      "importance",
      "cards",
    ]);
  });

  it("round-trips an open fence and hides an unfinished one", () => {
    const session = {
      v: 1 as const,
      status: "open" as const,
      method: "eisenhower" as const,
      tasks: [{ id: A, baseline: null }],
    };
    const text = formatPrioritisationMessage("Urgent versus important.", session);
    expect(parsePrioritisationMessage(text)).toEqual({
      body: "Urgent versus important.",
      session,
    });
    expect(parsePrioritisationMessage("Intro\n```prioritise\n{")).toEqual({
      body: "Intro",
      session: null,
    });
  });

  it("saves visible rank changes even when only one position key was rewritten", () => {
    const closed = closeSession({
      v: 1, status: "open", method: "rank",
      tasks: [{ id: A, baseline: "a" }, { id: B, baseline: "b" }],
    }, new Map([[A, task(A, "One", "c")], [B, task(B, "Two", "b")]]));
    expect(closed.changed).toBe(2);
    const message = formatPrioritisationMessage(formatClosedSummary(closed), closed);
    expect(parsePrioritisationMessage(message).session).toMatchObject({
      items: [{ id: B, beforeRank: 2 }, { id: A, beforeRank: 1 }],
    });
  });

  it("counts changed Eisenhower buckets from the stored baseline", () => {
    const open = {
      v: 1 as const,
      status: "open" as const,
      method: "eisenhower" as const,
      tasks: [
        { id: A, baseline: null },
        { id: B, baseline: "do" },
        { id: C, baseline: null },
      ],
    };
    const tasks = new Map<TaskId, Task>([
      [A, task(A, "One", "a", { quadrant: "do" })],
      [B, task(B, "Two", "b", { quadrant: "do" })],
      [C, task(C, "Three", "c", { quadrant: "schedule" })],
    ]);
    expect(sessionResult(open, tasks)).toEqual({
      changed: 2,
      counts: [
        { bucket: "do", count: 1 },
        { bucket: "schedule", count: 1 },
      ],
    });
    tasks.set(A, { ...tasks.get(A)!, notes: "Visit https://example.com", imageUrl: "https://example.com/before.png" });
    const closed = closeSession(open, tasks);
    tasks.set(A, { ...tasks.get(A)!, title: "Changed later", imageUrl: "https://example.com/after.png" });
    expect(closed.items?.[0]).toMatchObject({ title: "One", notes: "Visit https://example.com", imageUrl: "https://example.com/before.png" });
    expect(formatClosedSummary(closed)).toBe("Eisenhower · 2 changed · 1 Do, 1 Schedule");
    expect(closed.items).toMatchObject([
      { id: A, title: "One", beforeValue: null, value: "do" },
      { id: B, title: "Two", value: "do" },
      { id: C, title: "Three", value: "schedule" },
    ]);
  });

  it("reports a reorder count for rank and card pick", () => {
    expect(
      formatClosedSummary({
        v: 1,
        status: "closed",
        method: "cards",
        changed: 6,
      }),
    ).toBe("Card pick · 6 reordered items");
  });
});

describe("card pick binary insertion", () => {
  it("sorts by pairwise winners, with x2 jumping to the remaining extreme", () => {
    const order = [D, B, A, C];
    function moreImportant(left: TaskId, right: TaskId): TaskId {
      return order.indexOf(left) < order.indexOf(right) ? left : right;
    }
    let progress = startCardProgress([A, B, C, D]);
    while (progress.pending.length > 0) {
      const pair = nextCardPair(progress);
      if (!pair) {
        const settled = applyCardDecision(progress, A, 1);
        progress = settled.progress;
        continue;
      }
      const winner = moreImportant(pair.candidate, pair.pivot);
      progress = applyCardDecision(progress, winner, 1).progress;
    }
    expect(progress.ranked).toEqual(order);

    let jump = startCardProgress([A, B, C, D]);
    const first = nextCardPair(jump)!;
    jump = applyCardDecision(jump, first.candidate, 2).progress;
    expect(jump.ranked[0]).toBe(B);
    expect(jump.pending).toEqual([C, D]);
  });
});

describe("prioritisation session planning", () => {
  it("opens a local Eisenhower session without a model turn and freezes the previous card", () => {
    const folded = seed([task(A, "One", "a"), task(B, "Two", "b")]);
    const first = planOpenPrioritisation({
      method: "eisenhower",
      chatId: PERSONAL_THREAD_ID,
      messageId: "prio-1",
      folded,
      approved: DEFAULT_APPROVED_METHODS,
    });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const opened = commit(folded, first.commands);
    const second = planOpenPrioritisation({
      method: "cards",
      chatId: PERSONAL_THREAD_ID,
      messageId: "prio-2",
      folded: opened,
      approved: DEFAULT_APPROVED_METHODS,
    });
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    const next = commit(opened, second.commands);
    const previous = parsePrioritisationMessage(
      next.chats.get(PERSONAL_THREAD_ID)?.messages.find((message) => message.id === "prio-1")
        ?.text ?? "",
    );
    expect(previous.session?.status).toBe("closed");
    if (previous.session?.status !== "closed") return;
    expect(previous.session.changed).toBe(0);
    expect(previous.body).toContain("0 changed");
    const current = parsePrioritisationMessage(
      next.chats.get(PERSONAL_THREAD_ID)?.messages.find((message) => message.id === "prio-2")
        ?.text ?? "",
    );
    expect(current.session).toMatchObject({ status: "open", method: "cards" });
  });

  it("refuses an unapproved method and records a needs-approval card", () => {
    const folded = seed([task(A, "One", "a")]);
    const refused = planOpenPrioritisation({
      method: "eisenhower",
      chatId: PERSONAL_THREAD_ID,
      messageId: "prio-3",
      folded,
      approved: ["rank"],
    });
    expect(refused).toMatchObject({ ok: false, code: "unapproved" });
    const commands = planNeedsApproval({
      method: "eisenhower",
      chatId: PERSONAL_THREAD_ID,
      messageId: "prio-3",
      folded,
    });
    const next = commit(folded, commands);
    expect(
      parsePrioritisationMessage(
        next.chats.get(PERSONAL_THREAD_ID)?.messages.find((message) => message.id === "prio-3")
          ?.text ?? "",
      ).session,
    ).toEqual({ v: 1, status: "needs_approval", method: "eisenhower" });
  });

  it("freezes Done counts from the baseline after a quadrant write", () => {
    const folded = seed([task(A, "One", "a"), task(B, "Two", "b")]);
    const planned = planOpenPrioritisation({
      method: "eisenhower",
      chatId: PERSONAL_THREAD_ID,
      messageId: "prio-4",
      folded,
      approved: DEFAULT_APPROVED_METHODS,
    });
    expect(planned.ok).toBe(true);
    if (!planned.ok) return;
    let next = commit(folded, planned.commands);
    const placed = planBatch(
      next,
      [{ type: "task.update", input: { taskId: A, quadrant: "do" } }],
      { actor, now: "2026-12-02T00:02:00.000Z" },
    );
    if (Result.isFailure(placed)) throw new Error(placed.failure.message);
    const stamped = stampBatch(placed.success.drafts, {
      now: "2026-12-02T00:02:00.000Z",
      observedMaxAt: next.events.at(-1)?.at ?? null,
      eventIds: [EventId.make("00000000000000000000000099")],
    });
    if (Result.isFailure(stamped)) throw new Error(stamped.failure.message);
    next = foldEvents([...next.events, ...stamped.success]);
    next = commit(next, planClosePrioritisation({
      chatId: PERSONAL_THREAD_ID,
      messageId: "prio-4",
      folded: next,
    }));
    const closed = parsePrioritisationMessage(
      next.chats.get(PERSONAL_THREAD_ID)?.messages.find((message) => message.id === "prio-4")
        ?.text ?? "",
    );
    expect(closed.session).toMatchObject({
      status: "closed",
      changed: 1,
      counts: [{ bucket: "do", count: 1 }],
    });
    expect(closed.body).toBe("Eisenhower · 1 changed · 1 Do");
  });
});
