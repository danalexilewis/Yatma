import {
  BatchId,
  DeviceId,
  TaskId,
  legacyHeadingProjectId,
  emptyFolded,
  foldEvents,
  stackDayId,
  taskDayEntryId,
  taskTimingSummary,
  selectTodayTasks,
  reviewItemId,
  selectMorningSuggestions,
  PERSONAL_THREAD_ID,
  formatPrioritisationMessage,
  parsePrioritisationMessage,
  type OpenPrioritisationSession,
  type Event,
  type FoldedEntities,
} from "@yatma/core";
import { describe, expect, it } from "vite-plus/test";

import {
  createLocalMutationWriter,
  localUserActor,
  type LocalMutationWriterDeps,
} from "./mutations";
import { reconcileDocuments, renderDocuments } from "../db/documents";
import { planActivityTaskCommands } from "./activity";
import { planMorningReviewCommands, reviewFingerprint } from "./morningReviewPolicy";
import { planReplyFollowUp } from "./replyFollowUp";

function makeHarness(
  options: Partial<Pick<LocalMutationWriterDeps, "requestTimes" | "sessionGeneration">> = {},
) {
  let folded: FoldedEntities = emptyFolded();
  let published = 0;
  let failCommit = false;
  const deps: LocalMutationWriterDeps = {
    readSnapshot: async () => ({ folded, deviceId: "device-writer", lastSeenAt: null }),
    commitBatch: async (events) => {
      if (failCommit) throw new Error("injected storage failure");
      folded = foldEvents([...folded.events, ...events]);
      return folded;
    },
    publish: (next) => {
      published += 1;
      folded = next;
    },
    sessionGeneration: () => 0,
    now: () => "2026-10-15T00:00:00.000Z",
    ...options,
  };
  return {
    writer: createLocalMutationWriter(deps),
    get folded() {
      return folded;
    },
    get published() {
      return published;
    },
    set failCommit(value: boolean) {
      failCommit = value;
    },
  };
}

const actor = localUserActor("device-writer");
function createTask(id: string, title: string) {
  return {
    type: "task.create" as const,
    taskId: TaskId.make(id),
    input: { title, projectId: null },
  };
}

function updateTask(taskId: string, title: string) {
  return { type: "task.update" as const, input: { taskId: TaskId.make(taskId), title } };
}

async function openEisenhower(harness: ReturnType<typeof makeHarness>, messageId: string) {
  await harness.writer.execute(
    [
      createTask("t_ABCDEFG2", "Plan"),
      {
        type: "chat.create",
        chatId: PERSONAL_THREAD_ID,
        input: { projectId: null, title: "My thread" },
      },
    ],
    actor,
  );
  const task = harness.folded.tasks.get(TaskId.make("t_ABCDEFG2"))!;
  const session: OpenPrioritisationSession = {
    v: 1,
    status: "open",
    method: "eisenhower",
    tasks: [{ id: task.id, baseline: null }],
  };
  await harness.writer.execute(
    [
      {
        type: "chat.message",
        chatId: PERSONAL_THREAD_ID,
        messageId,
        role: "system",
        text: formatPrioritisationMessage("", session),
      },
    ],
    actor,
  );
  return { session, task };
}

describe("local mutation writer", () => {
  it("keeps a failed finish open and refuses to overwrite a later placement", async () => {
    const harness = makeHarness();
    const messageId = "activity-race";
    const { session, task } = await openEisenhower(harness, messageId);
    const input = {
      messageId,
      session,
      baseline: [task],
      tasks: [{ ...task, quadrant: "do" as const }],
      discard: false,
    };
    const before = harness.published;
    harness.failCommit = true;
    await expect(harness.writer.finishActivity(input, actor)).rejects.toMatchObject({
      code: "storage_failed",
    });
    expect(harness.published).toBe(before);
    harness.failCommit = false;
    await harness.writer.execute(
      [{ type: "task.update", input: { taskId: task.id, quadrant: "schedule" } }],
      actor,
    );
    await expect(harness.writer.finishActivity(input, actor)).rejects.toMatchObject({
      code: "activity_conflict",
    });
    expect(harness.folded.tasks.get(task.id)?.quadrant).toBe("schedule");
    const message = harness.folded.chats
      .get(PERSONAL_THREAD_ID)
      ?.messages.find((item) => item.id === messageId);
    expect(parsePrioritisationMessage(message!.text).session?.status).toBe("open");
  });
  it("moves only the out-of-place task in a scoped ranking", async () => {
    const harness = makeHarness();
    const { task: first } = await openEisenhower(harness, "activity-rank");
    await harness.writer.execute([createTask("t_ABCDEFG3", "Next")], actor);
    const second = harness.folded.tasks.get(TaskId.make("t_ABCDEFG3"))!;
    const session: OpenPrioritisationSession = {
      v: 1,
      status: "open",
      method: "rank",
      tasks: [
        { id: first.id, baseline: first.position },
        { id: second.id, baseline: second.position },
      ],
    };
    const commands = planActivityTaskCommands(session, [first, second], [second, first]);
    expect(commands).toEqual([
      {
        type: "task.update",
        input: { taskId: second.id, placement: { kind: "before", taskId: first.id } },
      },
    ]);
  });

  it("commits task changes and the same-id receipt once, including on duplicate submission", async () => {
    const harness = makeHarness();
    const { session, task } = await openEisenhower(harness, "activity-confirm");
    const staged = { ...task, quadrant: "do" as const };
    await harness.writer.finishActivity(
      {
        messageId: "activity-confirm",
        session,
        baseline: [task],
        tasks: [staged],
        discard: false,
      },
      actor,
    );
    const eventCount = harness.folded.events.length;
    await harness.writer.finishActivity(
      {
        messageId: "activity-confirm",
        session,
        baseline: [task],
        tasks: [staged],
        discard: false,
      },
      actor,
    );
    expect(harness.folded.events).toHaveLength(eventCount);
    expect(harness.folded.tasks.get(task.id)?.quadrant).toBe("do");
    const message = harness.folded.chats
      .get(PERSONAL_THREAD_ID)
      ?.messages.find((entry) => entry.id === "activity-confirm");
    expect(parsePrioritisationMessage(message!.text).session?.status).toBe("closed");
    expect(
      harness.folded.events.filter(
        (event) => event.type === "chat.message" && event.messageId === "activity-confirm",
      ),
    ).toHaveLength(2);
  });

  it("discards an activity without applying its staged task values", async () => {
    const harness = makeHarness();
    const { session, task } = await openEisenhower(harness, "activity-discard-test");
    await harness.writer.finishActivity(
      {
        messageId: "activity-discard-test",
        session,
        baseline: [task],
        tasks: [{ ...task, quadrant: "do" }],
        discard: true,
      },
      actor,
    );
    expect(harness.folded.tasks.get(task.id)?.quadrant).toBeNull();
    const message = harness.folded.chats
      .get(PERSONAL_THREAD_ID)
      ?.messages.find((entry) => entry.id === "activity-discard-test");
    expect(message?.text).toBe("Activity cancelled");
  });

  it("reverses daily edits, routine creation, and explicit corrections in one durable commit", async () => {
    const harness = makeHarness();
    const dayId = stackDayId("2026-10-15", "UTC");
    await harness.writer.execute(
      [
        { type: "day.ensure", date: "2026-10-15", timezone: "UTC" },
        {
          type: "day.add",
          dayId,
          kind: "activity",
          title: "Focus",
          entryId: "focus",
          allocationMinutes: 15,
        },
        {
          type: "player.play",
          entryId: "focus",
          intervalId: "focus-run",
          deviceId: DeviceId.make("device-writer"),
        },
        { type: "player.pause", entryId: "focus" },
      ],
      actor,
    );
    const closedAt = harness.folded.workIntervals.get("focus-run")!.endedAt;
    const batchId = BatchId.make("daily-edits");
    const changes = await harness.writer.execute(
      [
        { type: "day.update", entryId: "focus", set: { allocationMinutes: 20 } },
        { type: "preferences.update", set: { volume: 0.8 } },
        { type: "player.correct", intervalId: "focus-run", seconds: 60 },
        {
          type: "template.save",
          template: {
            id: "my-routine",
            title: "My routine",
            version: 1,
            updatedAt: "2026-10-15T00:00:00.000Z",
            items: [{ key: "focus", kind: "activity", title: "Focus", allocationMinutes: 15 }],
          },
        },
      ],
      actor,
      { batchId },
    );
    const beforeUndo = harness.published;
    await harness.writer.executeUndo(batchId, changes.events, actor, "Restore my plan");
    expect(harness.published).toBe(beforeUndo + 1);
    expect(harness.folded.dayEntries.get("focus")?.allocationMinutes).toBe(15);
    expect(harness.folded.stackPreferences.get("default")?.volume).toBe(0.5);
    expect(harness.folded.stackTemplates.get("my-routine")?.archived).toBe(true);
    expect(harness.folded.workIntervals.get("focus-run")).toMatchObject({
      endedAt: closedAt,
      correctedSeconds: null,
    });
  });
  it("converts legacy grouping in one durable commit, retries failures, and reads concurrent assignments", async () => {
    const harness = makeHarness();
    const taskId = TaskId.make("t_AAAAAAA6");
    await harness.writer.execute(
      [{ type: "task.create", taskId, input: { title: "Legacy task", tags: ["Home"] } }],
      actor,
    );
    harness.failCommit = true;
    await expect(harness.writer.consolidateProjects(actor)).rejects.toThrow(
      "Local changes could not be saved",
    );
    expect(harness.folded.projects.size).toBe(0);
    expect(harness.folded.tasks.get(taskId)?.tags).toEqual(["Home"]);
    const published = harness.published;
    harness.failCommit = false;
    // Queue the assignment first; migration must acquire its snapshot after this write.
    await Promise.all([
      harness.writer.execute(
        [
          {
            type: "project.create",
            projectId: legacyHeadingProjectId("Work"),
            input: { title: "Work" },
          },
          { type: "task.update", input: { taskId, projectId: legacyHeadingProjectId("Work") } },
        ],
        actor,
      ),
      harness.writer.consolidateProjects(actor),
    ]);
    expect(harness.published).toBe(published + 2);
    expect(harness.folded.tasks.get(taskId)).toMatchObject({
      projectId: legacyHeadingProjectId("Work"),
      tags: [],
    });
    expect(harness.folded.projects.size).toBe(2);
    await harness.writer.consolidateProjects(actor);
    expect(harness.published).toBe(published + 2);
  });

  it("serializes snapshot, planning, commit, and publication for overlapping edits", async () => {
    const harness = makeHarness();
    await Promise.all([
      harness.writer.execute([createTask("t_AAAAAAA1", "One")], actor),
      harness.writer.execute([createTask("t_AAAAAAA2", "Two")], actor),
    ]);
    expect(harness.folded.tasks.size).toBe(2);
    expect(harness.published).toBe(2);
  });

  it("does not publish when durable commit fails", async () => {
    const harness = makeHarness();
    harness.failCommit = true;
    await expect(harness.writer.execute([createTask("t_AAAAAAA3", "Fail")], actor)).rejects.toThrow(
      "Local changes could not be saved",
    );
    expect(harness.folded.tasks.size).toBe(0);
    expect(harness.published).toBe(0);
  });

  it("keeps the saved batch available for undo when a later batch commit fails", async () => {
    const harness = makeHarness();
    const taskId = "t_AAAAAAT6";
    await harness.writer.execute([createTask(taskId, "Before")], actor);
    const batchId = BatchId.make("recover-after-failure");
    const saved = await harness.writer.execute([updateTask(taskId, "Saved change")], actor, {
      batchId,
    });
    const publishedAfterSave = harness.published;

    harness.failCommit = true;
    await expect(
      harness.writer.execute([updateTask(taskId, "Uncommitted")], actor),
    ).rejects.toThrow("Local changes could not be saved");
    expect(harness.published).toBe(publishedAfterSave);
    expect(harness.folded.tasks.get(TaskId.make(taskId))?.title).toBe("Saved change");

    harness.failCommit = false;
    const undo = await harness.writer.executeUndo(
      batchId,
      saved.events,
      actor,
      "Recover saved edit",
    );
    expect(undo.events).toHaveLength(1);
    expect(harness.folded.tasks.get(TaskId.make(taskId))?.title).toBe("Before");
    expect(harness.folded.events.at(-1)).toMatchObject({
      type: "task.updated",
      reason: "Recover saved edit",
    });
  });

  it("skips undo when a later edit returns the field to its prior value", async () => {
    const harness = makeHarness();
    const taskId = "t_AAAAAAA4";
    await harness.writer.execute([createTask(taskId, "Original")], actor);
    const batchId = BatchId.make("turn-batch");
    const turn = await harness.writer.execute([updateTask(taskId, "Turn value")], actor, {
      batchId,
    });
    await harness.writer.execute([updateTask(taskId, "Original")], actor);

    const undo = await harness.writer.executeUndo(
      batchId,
      turn.events as readonly Event[],
      {
        kind: "user",
        deviceId: DeviceId.make("device-writer"),
      },
      "Undo test batch",
    );
    expect(undo.events).toHaveLength(0);
    expect(undo.skipped).toContainEqual({
      entityId: taskId,
      field: "title",
      reason: "changed_since",
    });
    expect(harness.folded.tasks.get(TaskId.make(taskId))?.title).toBe("Original");
  });

  it("reverts a complete planned command batch in one commit", async () => {
    const harness = makeHarness();
    const taskId = "t_AAAAAAA5";
    await harness.writer.execute([createTask(taskId, "Before")], actor);
    const batchId = BatchId.make("multi-edit-batch");
    const edit = await harness.writer.execute(
      [
        {
          type: "task.update",
          input: { taskId: TaskId.make(taskId), title: "After", notes: "Added note" },
        },
      ],
      actor,
      { batchId },
    );
    const commitsBeforeUndo = harness.published;
    const undo = await harness.writer.executeUndo(batchId, edit.events, actor, "Undo test edit");
    expect(harness.published).toBe(commitsBeforeUndo + 1);
    expect(undo.events).toHaveLength(1);
    expect(undo.skipped).toHaveLength(0);
    expect(harness.folded.tasks.get(TaskId.make(taskId))?.title).toBe("Before");
    expect(harness.folded.tasks.get(TaskId.make(taskId))?.notes).toBe("");
  });
});

it("persists text-only todos, skips no-ops and undoes the checklist without creating tasks", async () => {
  const harness = makeHarness();
  const taskId = TaskId.make("t_AAAAAAT1");
  await harness.writer.execute([createTask(taskId, "Checklist")], actor);
  const batchId = BatchId.make("todo-edit");
  const todos = [
    { text: "Read the brief", done: false },
    { text: "Check dates", done: true },
  ];
  const edit = await harness.writer.execute(
    [{ type: "task.update", input: { taskId, todos } }],
    actor,
    { batchId },
  );
  expect(harness.folded.tasks.get(taskId)?.todos).toEqual(todos);
  expect(harness.folded.tasks.size).toBe(1);
  expect(foldEvents(harness.folded.events).tasks.get(taskId)?.todos).toEqual(todos);
  const noop = await harness.writer.execute(
    [{ type: "task.update", input: { taskId, todos } }],
    actor,
  );
  expect(noop.events).toHaveLength(0);
  await harness.writer.executeUndo(batchId, edit.events, actor, "Undo checklist");
  expect(harness.folded.tasks.get(taskId)?.todos).toEqual([]);
});

it("does not publish a checklist when storage rejects its save", async () => {
  const harness = makeHarness();
  const taskId = TaskId.make("t_AAAAAAT2");
  await harness.writer.execute([createTask(taskId, "Checklist")], actor);
  harness.failCommit = true;
  await expect(
    harness.writer.execute(
      [{ type: "task.update", input: { taskId, todos: [{ text: "Unsaved", done: false }] } }],
      actor,
    ),
  ).rejects.toThrow();
  expect(harness.folded.tasks.get(taskId)?.todos).toEqual([]);
});

it("accepts todos on creation and rejects blank checklist entries atomically", async () => {
  const harness = makeHarness();
  const taskId = TaskId.make("t_AAAAAAT3");
  const todos = [{ text: "Initial item", done: false }];
  await harness.writer.execute(
    [{ type: "task.create", taskId, input: { title: "Checklist", todos } }],
    actor,
  );
  expect(harness.folded.tasks.get(taskId)?.todos).toEqual(todos);
  await expect(
    harness.writer.execute(
      [{ type: "task.update", input: { taskId, todos: [{ text: "", done: false }] } }],
      actor,
    ),
  ).rejects.toThrow();
  expect(harness.folded.tasks.get(taskId)?.todos).toEqual(todos);
});

it("stores schedule and deadline separately and undoes priority/schedule without changing the deadline", async () => {
  const harness = makeHarness();
  const taskId = TaskId.make("t_AAAAAAS1");
  await harness.writer.execute(
    [{ type: "task.create", taskId, input: { title: "Tax return", dueDate: "2026-12-31" } }],
    actor,
  );
  const batchId = BatchId.make("schedule-edit");
  const edit = await harness.writer.execute(
    [{ type: "task.update", input: { taskId, priority: "high", scheduledDate: "2026-11-15" } }],
    actor,
    { batchId },
  );
  expect(foldEvents(harness.folded.events).tasks.get(taskId)).toMatchObject({
    priority: "high",
    scheduledDate: "2026-11-15",
    dueDate: "2026-12-31",
  });
  await harness.writer.executeUndo(batchId, edit.events, actor, "Undo scheduling");
  expect(harness.folded.tasks.get(taskId)).toMatchObject({
    priority: null,
    scheduledDate: null,
    dueDate: "2026-12-31",
  });
  await expect(
    harness.writer.execute(
      [{ type: "task.update", input: { taskId, scheduledDate: "2026-02-30" } }],
      actor,
    ),
  ).rejects.toThrow();
});

describe("morning review actions", () => {
  const date = "2026-10-15";
  const timezone = "UTC";
  const dayId = stackDayId(date, timezone);
  const context = { date, timezone, actor, now: "2026-10-15T08:00:00.000Z" };

  it("approves, removes and reorders in one batch before Today's entries exist, then undoes", async () => {
    const h = makeHarness();
    const quote = TaskId.make("t_ABCDEFG2");
    const payroll = TaskId.make("t_ABCDEFG3");
    const budget = TaskId.make("t_ABCDEFG4");
    await h.writer.execute(
      [
        {
          type: "task.create",
          taskId: quote,
          input: { title: "Quote", scheduledDate: date, dueDate: date },
        },
        { type: "task.create", taskId: payroll, input: { title: "Payroll", scheduledDate: date } },
        {
          type: "task.create",
          taskId: budget,
          input: { title: "Budget", scheduledDate: "2026-10-14" },
        },
      ],
      actor,
    );
    expect(h.folded.days.has(dayId)).toBe(false);
    expect(selectMorningSuggestions(h.folded, date).map((task) => task.id)).toEqual([budget]);
    const batchId = BatchId.make("morning-review:test");
    const result = await h.writer.execute(
      (folded) =>
        planMorningReviewCommands(
          folded,
          [
            { kind: "add", taskId: budget },
            { kind: "remove", taskId: quote },
            { kind: "first", taskId: payroll },
          ],
          context,
        ),
      actor,
      { batchId },
    );
    expect(result.events.every((event) => event.batch === batchId)).toBe(true);
    expect(selectTodayTasks(h.folded, date, dayId).map((task) => task.id)).toEqual([
      payroll,
      budget,
    ]);
    expect(h.folded.tasks.get(quote)).toMatchObject({
      scheduledDate: null,
      dueDate: date,
      status: "todo",
    });
    await h.writer.executeUndo(batchId, result.events, actor, "Undo the morning review");
    expect(h.folded.tasks.get(budget)?.scheduledDate).toBe("2026-10-14");
    expect(selectTodayTasks(h.folded, date, dayId).map((task) => task.id)).toEqual([
      quote,
      payroll,
    ]);
  });

  it("returns unranked work for one day, reorders suggestions and undoes both moves", async () => {
    const h = makeHarness();
    const planned = TaskId.make("t_ABCDEFG2");
    const ranked = TaskId.make("t_ABCDEFG3");
    const dueDate = "2026-10-29";
    await h.writer.execute(
      [
        {
          type: "task.create",
          taskId: planned,
          input: { title: "Quote", scheduledDate: date, dueDate },
        },
        { type: "task.create", taskId: ranked, input: { title: "Budget", priority: "high" } },
        { type: "day.ensure", date, timezone },
      ],
      actor,
    );
    const original = h.folded.tasks.get(ranked);
    const returnId = BatchId.make("morning-review:return");
    const orderId = BatchId.make("morning-review:order");
    function ids() {
      return selectMorningSuggestions(foldEvents(h.folded.events), date).map((row) => row.id);
    }
    const moved = await h.writer.execute(
      (snapshot) =>
        planMorningReviewCommands(
          snapshot,
          [{ kind: "suggest", taskId: planned, beforeTaskId: null }],
          context,
        ),
      actor,
      { batchId: returnId },
    );
    expect(ids()).toEqual([ranked, planned]);
    expect(selectMorningSuggestions(h.folded, "2026-10-16").map((row) => row.id)).toEqual([ranked]);
    expect(h.folded.tasks.get(planned)).toMatchObject({ scheduledDate: null, dueDate });
    expect(selectTodayTasks(h.folded, date, dayId)).toEqual([]);
    const reordered = await h.writer.execute(
      (snapshot) =>
        planMorningReviewCommands(
          snapshot,
          [{ kind: "suggest", taskId: planned, beforeTaskId: ranked }],
          context,
        ),
      actor,
      { batchId: orderId },
    );
    expect(ids()).toEqual([planned, ranked]);
    expect(h.folded.tasks.get(ranked)).toEqual(original);
    expect(
      planMorningReviewCommands(
        h.folded,
        [{ kind: "suggest", taskId: ranked, beforeTaskId: null }],
        context,
      ),
    ).toEqual([]);
    await h.writer.executeUndo(orderId, reordered.events, actor, "Undo reorder");
    expect(ids()).toEqual([ranked, planned]);
    await h.writer.executeUndo(returnId, moved.events, actor, "Return to plan");
    expect(ids()).toEqual([ranked]);
    expect(selectTodayTasks(h.folded, date, dayId).map((row) => row.id)).toEqual([planned]);
  });

  it("restores a first reorder even after Today reassembles", async () => {
    const h = makeHarness();
    const first = TaskId.make("t_ABCDEFG2");
    const last = TaskId.make("t_ABCDEFG3");
    await h.writer.execute(
      [
        { type: "task.create", taskId: first, input: { title: "Quote", scheduledDate: date } },
        { type: "task.create", taskId: last, input: { title: "Budget", scheduledDate: date } },
      ],
      actor,
    );
    const today = () => selectTodayTasks(h.folded, date, dayId).map((row) => row.id);
    expect(today()).toEqual([first, last]);
    const batchId = BatchId.make("morning-review:first-move");
    const moved = await h.writer.execute(
      (snapshot) =>
        planMorningReviewCommands(
          snapshot,
          [{ kind: "before", taskId: first, beforeTaskId: null }],
          context,
        ),
      actor,
      { batchId },
    );
    expect(today()).toEqual([last, first]);
    await h.writer.executeUndo(batchId, moved.events, actor, "Undo first reorder");
    expect(today()).toEqual([first, last]);
    await h.writer.execute([{ type: "day.ensure", date, timezone }], actor);
    expect(today()).toEqual([first, last]);
  });

  it("keeps the original estimate and deadline when planning a shorter day from priorities", async () => {
    const h = makeHarness();
    const ranked = TaskId.make("t_ABCDEFG2");
    const carryover = TaskId.make("t_ABCDEFG3");
    const future = TaskId.make("t_ABCDEFG4");
    await h.writer.execute(
      [
        {
          type: "task.create",
          taskId: ranked,
          input: { title: "Draft proposal", priority: "high", estimateMinutes: 45 },
        },
        {
          type: "task.create",
          taskId: carryover,
          input: { title: "Receipts", scheduledDate: "2026-10-14", dueDate: "2026-10-20" },
        },
        {
          type: "task.create",
          taskId: future,
          input: { title: "Call printer", priority: "high", scheduledDate: "2026-10-16" },
        },
      ],
      actor,
    );
    expect(selectMorningSuggestions(h.folded, date).map((task) => task.id)).toEqual([
      carryover,
      ranked,
    ]);
    await h.writer.execute(
      (folded) =>
        planMorningReviewCommands(
          folded,
          [
            { kind: "next_week", taskId: carryover },
            { kind: "add", taskId: ranked, minutes: 25 },
          ],
          context,
        ),
      actor,
    );
    expect(h.folded.tasks.get(carryover)).toMatchObject({
      scheduledDate: "2026-10-19",
      dueDate: "2026-10-20",
    });
    expect(h.folded.tasks.get(ranked)).toMatchObject({ scheduledDate: date, estimateMinutes: 45 });
    expect(h.folded.dayEntries.get(taskDayEntryId(dayId, ranked))?.allocationMinutes).toBe(25);
    expect(selectMorningSuggestions(h.folded, date)).toEqual([]);
  });

  it("waits past old imported mail, groups new replies ahead of carryovers and undoes approval", async () => {
    const h = makeHarness();
    const taskId = TaskId.make("t_ABCDEFG2");
    const yesterday = TaskId.make("t_ABCDEFG3");
    const now = Date.parse(context.now);
    function email(id: string, offset: number) {
      return {
        type: "review.receive" as const,
        input: {
          id: reviewItemId("gmail", id),
          taskId,
          source: "gmail" as const,
          sourceId: id,
          sourceRevision: "1",
          title: "Re: Coffee",
          gmailThreadId: "coffee",
          gmailInternalDate: String(now + offset),
          gmailMatched: true,
          sourceUrl: null,
          receivedAt: new Date(now + 10_000).toISOString(),
        },
      };
    }
    await h.writer.execute(
      [
        {
          type: "task.create",
          taskId,
          input: {
            title: "Book a meeting",
            priority: "high",
            dueDate: "2026-11-02",
            scheduledDate: date,
          },
        },
        {
          type: "task.create",
          taskId: yesterday,
          input: { title: "Print", scheduledDate: "2026-10-14" },
        },
        { type: "day.ensure", date, timezone },
      ],
      actor,
    );
    const before = h.folded.tasks.get(taskId)!;
    await h.writer.execute((snapshot) => planReplyFollowUp(snapshot, before, 14, date, now), actor);
    expect(h.folded.tasks.get(taskId)).toMatchObject({
      scheduledDate: null,
      dueDate: "2026-11-02",
      replyFollowUp: { followUpOn: "2026-10-29" },
    });
    expect(selectTodayTasks(h.folded, date, dayId)).toEqual([]);
    await h.writer.execute([email("delayed", -1)], actor);
    expect(selectMorningSuggestions(h.folded, date).map((row) => row.id)).toEqual([yesterday]);
    expect(selectMorningSuggestions(h.folded, "2026-10-28")).toHaveLength(0);
    expect(selectMorningSuggestions(h.folded, "2026-10-29")[0]?.signal).toBe("followUp");
    await h.writer.execute([email("first", 1)], actor);
    await h.writer.execute(
      (snapshot) =>
        planMorningReviewCommands(
          snapshot,
          [{ kind: "suggest", taskId, beforeTaskId: null }],
          context,
        ),
      actor,
    );
    expect(selectMorningSuggestions(h.folded, date).map((row) => row.id)).toEqual([
      yesterday,
      taskId,
    ]);
    const key = reviewFingerprint(h.folded, null, date, timezone);
    await h.writer.execute([email("second", 2)], actor);
    expect(reviewFingerprint(h.folded, null, date, timezone)).not.toBe(key);
    expect(
      selectMorningSuggestions(h.folded, date).map(({ id, signal, messages }) => [
        id,
        signal,
        messages,
      ]),
    ).toEqual([
      [taskId, "reply", 2],
      [yesterday, "carryover", 0],
    ]);
    expect(selectMorningSuggestions(h.folded, "2026-10-30").map((row) => row.signal)).toEqual([
      "reply",
    ]);
    const batchId = BatchId.make("morning-review:mail");
    const accepted = await h.writer.execute(
      (snapshot) =>
        planMorningReviewCommands(snapshot, [{ kind: "add", taskId, minutes: 10 }], context),
      actor,
      { batchId },
    );
    expect(h.folded.tasks.get(taskId)?.replyFollowUp).toBeNull();
    expect(selectTodayTasks(h.folded, date, dayId).map((row) => row.id)).toEqual([taskId]);
    expect(h.folded.reviewItems.get(reviewItemId("gmail", "first"))?.disposition).toBe("today");
    expect(h.folded.reviewItems.get(reviewItemId("gmail", "second"))?.disposition).toBe("today");
    await h.writer.executeUndo(batchId, accepted.events, actor, "Undo adding the meeting");
    expect(selectMorningSuggestions(h.folded, date)[0]).toMatchObject({
      id: taskId,
      signal: "reply",
      messages: 2,
      replyFollowUp: { followUpOn: "2026-10-29" },
    });
    await h.writer.execute(
      (snapshot) => planMorningReviewCommands(snapshot, [{ kind: "tomorrow", taskId }], context),
      actor,
    );
    expect(selectMorningSuggestions(h.folded, date).map((row) => row.id)).toEqual([yesterday]);
    expect(h.folded.tasks.get(taskId)?.scheduledDate).toBe("2026-10-16");
  });

  it("keeps a later scheduling choice when undoing follow-up approval", async () => {
    const h = makeHarness();
    const taskId = TaskId.make("t_ABCDEFG2");
    await h.writer.execute(
      [
        createTask(taskId, "Arrange a meeting"),
        { type: "task.update", input: { taskId, replyFollowUp: { since: 1, followUpOn: date } } },
      ],
      actor,
    );
    const batchId = BatchId.make("morning-review:follow-up");
    const approved = await h.writer.execute(
      (snapshot) => planMorningReviewCommands(snapshot, [{ kind: "add", taskId }], context),
      actor,
      { batchId },
    );
    await h.writer.execute(
      [{ type: "task.update", input: { taskId, scheduledDate: "2026-10-19" } }],
      actor,
    );
    const result = await h.writer.executeUndo(batchId, approved.events, actor, "Undo approval");
    expect(result.skipped.some((change) => change.field === "replyFollowUp")).toBe(true);
    expect(h.folded.tasks.get(taskId)).toMatchObject({
      replyFollowUp: null,
      scheduledDate: "2026-10-19",
    });
  });

  it("sets the next task after the running entry and switches timers only for Start now", async () => {
    const h = makeHarness();
    const current = TaskId.make("t_ABCDEFG2");
    const last = TaskId.make("t_ABCDEFG3");
    const next = TaskId.make("t_ABCDEFG4");
    const start = TaskId.make("t_ABCDEFG5");
    await h.writer.execute(
      [
        { type: "task.create", taskId: current, input: { title: "Writing", scheduledDate: date } },
        { type: "task.create", taskId: last, input: { title: "Email", scheduledDate: date } },
        { type: "task.create", taskId: next, input: { title: "Call", priority: "high" } },
        { type: "task.create", taskId: start, input: { title: "Sign", priority: "high" } },
        { type: "day.ensure", date, timezone },
        {
          type: "player.play",
          entryId: taskDayEntryId(dayId, current),
          intervalId: "writing",
          deviceId: DeviceId.make("device-writer"),
        },
      ],
      actor,
    );
    const today = () => selectTodayTasks(h.folded, date, dayId).map((row) => row.id);
    await h.writer.execute(
      (snapshot) =>
        planMorningReviewCommands(
          snapshot,
          [{ kind: "add", taskId: next, minutes: 25, placement: "next" }],
          context,
        ),
      actor,
    );
    expect(today()).toEqual([current, next, last]);
    expect(h.folded.workIntervals.get("writing")?.endedAt).toBeNull();
    await h.writer.execute(
      (snapshot) =>
        planMorningReviewCommands(
          snapshot,
          [{ kind: "add", taskId: start, minutes: 15, placement: "now" }],
          { ...context, intervalId: "signature" },
        ),
      actor,
    );
    expect(today()).toEqual([start, current, next, last]);
    expect(h.folded.workIntervals.get("writing")?.endedAt).toBeTruthy();
    expect(h.folded.workIntervals.get("signature")).toMatchObject({
      entryId: taskDayEntryId(dayId, start),
      endedAt: null,
    });
  });

  it("keeps a running task scheduled and its interval open", async () => {
    const h = makeHarness();
    const taskId = TaskId.make("t_ABCDEFG2");
    await h.writer.execute(
      [
        { type: "task.create", taskId, input: { title: "Payroll", scheduledDate: date } },
        { type: "day.ensure", date, timezone },
        {
          type: "player.play",
          entryId: taskDayEntryId(dayId, taskId),
          intervalId: "payroll-run",
          deviceId: DeviceId.make("device-writer"),
        },
      ],
      actor,
    );
    await expect(
      h.writer.execute(
        (folded) => planMorningReviewCommands(folded, [{ kind: "remove", taskId }], context),
        actor,
      ),
    ).rejects.toThrow("Stop this task in Today");
    expect(h.folded.tasks.get(taskId)?.scheduledDate).toBe(date);
    expect(() =>
      planMorningReviewCommands(
        h.folded,
        [{ kind: "suggest", taskId, beforeTaskId: null }],
        context,
      ),
    ).toThrow("Pause this task");
    expect(() =>
      planMorningReviewCommands(h.folded, [{ kind: "defer", taskId, date: "2026-10-23" }], context),
    ).toThrow("Pause this task");
    expect(h.folded.workIntervals.get("payroll-run")?.endedAt).toBeNull();
    expect(selectMorningSuggestions(h.folded, "2026-10-16")).toEqual([]);
  });

  it("removes cancelled work from the player without counting it as completed", async () => {
    const h = makeHarness();
    const taskId = TaskId.make("t_ABCDEFG2");
    const entryId = taskDayEntryId(dayId, taskId);
    await h.writer.execute(
      [
        { type: "task.create", taskId, input: { title: "Old venue", scheduledDate: date } },
        { type: "day.ensure", date, timezone },
        {
          type: "player.play",
          entryId,
          intervalId: "venue-run",
          deviceId: DeviceId.make("device-writer"),
        },
      ],
      actor,
    );
    await h.writer.execute(
      [
        { type: "task.update", input: { taskId, status: "cancelled" } },
        { type: "day.ensure", date, timezone },
      ],
      actor,
    );
    const replay = foldEvents(h.folded.events);
    expect(replay.tasks.get(taskId)).toMatchObject({
      status: "cancelled",
      deletedAt: null,
      completedAt: null,
    });
    expect(replay.workIntervals.get("venue-run")?.endedAt).toBeTruthy();
    expect(replay.dayEntries.get(entryId)?.status).toBe("removed");
    expect(selectTodayTasks(replay, date, dayId)).toEqual([]);
    expect(taskTimingSummary(replay.tasks.values()).reported).toBe(0);
  });

  it("rejects the full batch when an earlier edit changes a requested task's membership", async () => {
    const h = makeHarness();
    const quote = TaskId.make("t_ABCDEFG2");
    const payroll = TaskId.make("t_ABCDEFG3");
    await h.writer.execute(
      [
        { type: "task.create", taskId: quote, input: { title: "Quote", scheduledDate: date } },
        { type: "task.create", taskId: payroll, input: { title: "Payroll", scheduledDate: date } },
      ],
      actor,
    );
    const move = h.writer.execute(
      [{ type: "task.update", input: { taskId: payroll, scheduledDate: null } }],
      actor,
    );
    const review = h.writer.execute(
      (folded) =>
        planMorningReviewCommands(
          folded,
          [
            { kind: "remove", taskId: quote },
            { kind: "first", taskId: payroll },
          ],
          context,
        ),
      actor,
    );
    await expect(review).rejects.toThrow("no longer planned for today");
    await move;
    expect(h.folded.tasks.get(quote)?.scheduledDate).toBe(date);
  });
});

describe("optional completion time", () => {
  const id = TaskId.make("t_AAAAAAA1");
  const done = { type: "task.update" as const, input: { taskId: id, status: "done" as const } };
  const now = "2026-10-15T08:00:00.000Z";

  it("offers the 100th distinct report and stops prompting in the same batch", async () => {
    const prompts: string[][] = [];
    const h = makeHarness({
      requestTimes: async ({ tasks, reported }) => {
        expect(reported).toBe(99);
        prompts.push(tasks.map(({ task }) => task.id));
        return tasks.map(({ task, updatedAt }) => ({ taskId: task.id, updatedAt, minutes: 13 }));
      },
    });
    const seeds = Array.from({ length: 99 }, (_, i) =>
      createTask(`t_${String(i).padStart(8, "0")}`, "Completed"),
    );
    const extra = createTask("t_BBBBBBB2", "After training");
    await h.writer.execute([...seeds, createTask(id, "Hundredth"), extra], actor);
    await h.writer.execute(
      seeds.map(({ taskId }) => ({
        type: "task.update" as const,
        input: { taskId, status: "done" as const, actualMinutes: 10 },
      })),
      actor,
    );
    await h.writer.execute(
      [done, { type: "task.update", input: { taskId: extra.taskId, status: "done" } }],
      actor,
    );
    expect(prompts).toEqual([[id]]);
    expect(h.folded.tasks.get(id)?.actualMinutes).toBe(13);
    expect(h.folded.tasks.get(extra.taskId)?.actualMinutes).toBeUndefined();
    expect(taskTimingSummary(foldEvents(h.folded.events).tasks.values())).toMatchObject({
      reported: 100,
      remaining: 0,
    });
    await h.writer.execute([{ type: "task.update", input: { taskId: id, status: "todo" } }], actor);
    expect(h.folded.tasks.get(id)?.actualMinutes).toBeNull();
    await h.writer.execute([done], actor);
    expect(prompts).toEqual([[id], [id]]);
    expect(taskTimingSummary(h.folded.tasks.values()).reported).toBe(100);
  });

  it("replays skipped and timed completions together without counting an estimate", async () => {
    const other = createTask("t_BBBBBBB2", "Reported");
    const h = makeHarness({
      requestTimes: async ({ tasks }) =>
        tasks.map(({ task, updatedAt }) => ({
          taskId: task.id,
          updatedAt,
          minutes: task.id === id ? null : 7.5,
        })),
    });
    await h.writer.execute(
      [
        { type: "task.create", taskId: id, input: { title: "Welcome", estimateMinutes: 10 } },
        other,
      ],
      actor,
    );
    await h.writer.execute(
      [done, { type: "task.update", input: { taskId: other.taskId, status: "done" } }],
      actor,
    );
    const replay = foldEvents(h.folded.events);
    const files = renderDocuments({}, h.folded);
    expect(files[`tasks/${id}.md`]).not.toContain("actualMinutes");
    expect(files[`tasks/${other.taskId}.md`]).toContain("actualMinutes: 7.5");
    expect(reconcileDocuments(files, replay, replay, "device-writer")).toEqual([]);
    expect(replay.tasks.get(id)).toMatchObject({ status: "done", estimateMinutes: 10 });
    expect(replay.tasks.get(id)?.actualMinutes).toBeUndefined();
    expect(replay.tasks.get(other.taskId)).toMatchObject({ status: "done", actualMinutes: 7.5 });
    expect(taskTimingSummary(replay.tasks.values())).toMatchObject({
      reported: 1,
      totalMinutes: 7.5,
      paired: 0,
      estimatedMinutes: 0,
    });
    expect(h.published).toBe(2);
  });

  it("finishes a linked player entry without inferring time from tracked work", async () => {
    const date = now.slice(0, 10);
    const timezone = "UTC";
    const entryId = taskDayEntryId(stackDayId(date, timezone), id);
    const h = makeHarness({
      requestTimes: async ({ tasks }) => [
        { taskId: id, updatedAt: tasks[0]!.updatedAt, minutes: null },
      ],
    });
    await h.writer.execute(
      [
        { type: "task.create", taskId: id, input: { title: "Notes", scheduledDate: date } },
        { type: "day.ensure", date, timezone },
        {
          type: "player.play",
          entryId,
          intervalId: "work",
          deviceId: DeviceId.make("device-writer"),
        },
      ],
      actor,
    );
    await h.writer.execute([{ type: "player.finish", entryId }], actor);
    const replay = foldEvents(h.folded.events);
    expect(replay.tasks.get(id)?.status).toBe("done");
    expect(replay.dayEntries.get(entryId)?.status).toBe("done");
    expect(replay.tasks.get(id)?.actualMinutes).toBeUndefined();
    expect(taskTimingSummary(replay.tasks.values()).reported).toBe(0);
  });

  it("preserves a later time correction when undoing an earlier completion", async () => {
    const h = makeHarness();
    const date = now.slice(0, 10);
    const timezone = "UTC";
    const entryId = taskDayEntryId(stackDayId(date, timezone), id);
    await h.writer.execute(
      [
        { type: "task.create", taskId: id, input: { title: "Notes", scheduledDate: date } },
        { type: "day.ensure", date, timezone },
      ],
      actor,
    );
    const batchId = BatchId.make("earlier-completion");
    const result = await h.writer.execute(
      [{ type: "player.finish", entryId, actualMinutes: 11 }],
      actor,
      { batchId },
    );
    await h.writer.execute(
      [{ type: "task.update", input: { taskId: id, actualMinutes: 15 } }],
      actor,
    );
    const undo = await h.writer.executeUndo(batchId, result.events, actor, "Undo completion");
    expect(undo.events).toHaveLength(0);
    expect(h.folded.tasks.get(id)).toMatchObject({ status: "done", actualMinutes: 15 });
    expect(h.folded.dayEntries.get(entryId)?.status).toBe("done");
  });

  it("does not publish any change when time is invalid or the prompt is cancelled", async () => {
    for (const minutes of [0, -1, NaN, Infinity, null]) {
      const h = makeHarness({
        requestTimes: async ({ tasks }) => {
          if (minutes === null) throw new Error("Cancelled");
          return [{ taskId: id, updatedAt: tasks[0]!.updatedAt, minutes }];
        },
      });
      await h.writer.execute([createTask(id, "Notes")], actor);
      await expect(h.writer.execute([updateTask(id, "Edited"), done], actor)).rejects.toThrow();
      expect(h.folded.tasks.get(id)).toMatchObject({ title: "Notes", status: "todo" });
      expect(h.published).toBe(1);
    }
  });

  it.each([12, null])(
    "releases the lock and rejects stale answers after a competing write (%s minutes)",
    async (minutes) => {
      const h = makeHarness({
        requestTimes: async ({ tasks }) => {
          await h.writer.execute([updateTask(id, "Other tab")], actor);
          return [{ taskId: id, updatedAt: tasks[0]!.updatedAt, minutes }];
        },
      });
      await h.writer.execute([createTask(id, "Notes")], actor);
      await expect(h.writer.execute([done], actor)).rejects.toThrow("changed");
      expect(h.folded.tasks.get(id)).toMatchObject({ title: "Other tab", status: "todo" });
    },
  );

  it("rejects an answer from the previous workspace", async () => {
    let generation = 1;
    const h = makeHarness({
      sessionGeneration: () => generation,
      requestTimes: async ({ tasks }) => {
        generation++;
        return [{ taskId: id, updatedAt: tasks[0]!.updatedAt, minutes: 12 }];
      },
    });
    await h.writer.execute([createTask(id, "Notes")], actor);
    await expect(h.writer.execute([done], actor)).rejects.toMatchObject({
      code: "session_changed",
    });
    expect(h.published).toBe(1);
  });

  it("saves a report with player completion, keeps estimates distinct and reverses both fields on undo", async () => {
    const date = now.slice(0, 10);
    const timezone = "UTC";
    const entryId = taskDayEntryId(stackDayId(date, timezone), id);
    const batchId = BatchId.make("report-from-player");
    const h = makeHarness({
      requestTimes: async ({ tasks }) =>
        tasks.map(({ task, updatedAt }) => ({
          taskId: task.id,
          updatedAt,
          minutes: 24,
        })),
    });
    await h.writer.execute(
      [
        {
          type: "task.create",
          taskId: id,
          input: { title: "Estimate", scheduledDate: date, estimateMinutes: 18 },
        },
        { type: "day.ensure", date, timezone },
      ],
      actor,
    );
    const result = await h.writer.execute([{ type: "player.finish", entryId }], actor, { batchId });
    expect(h.published).toBe(2);
    expect(h.folded.tasks.get(id)).toMatchObject({
      status: "done",
      estimateMinutes: 18,
      actualMinutes: 24,
    });
    expect(taskTimingSummary(h.folded.tasks.values())).toMatchObject({
      paired: 1,
      actualMinutes: 24,
      estimatedMinutes: 18,
    });
    await h.writer.executeUndo(batchId, result.events, actor, "Undo completion");
    expect(h.folded.tasks.get(id)).toMatchObject({
      status: "todo",
      estimateMinutes: 18,
      actualMinutes: null,
    });
    expect(h.folded.dayEntries.get(entryId)?.status).toBe("pending");
    expect(taskTimingSummary(h.folded.tasks.values()).reported).toBe(0);
  });
});
