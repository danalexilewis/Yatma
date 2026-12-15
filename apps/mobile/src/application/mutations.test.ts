import {
  BatchId,
  DeviceId,
  TaskId,
  legacyHeadingProjectId,
  emptyFolded,
  foldEvents,
  stackDayId,
  taskDayEntryId,
  selectTodayTasks,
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
import { planActivityTaskCommands } from "./activity";
import { planMorningReviewCommands, selectMorningSuggestions } from "./morningReviewPolicy";

function makeHarness() {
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
    expect(h.folded.workIntervals.get("payroll-run")?.endedAt).toBeNull();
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
