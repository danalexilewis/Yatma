// Copyright (c) T3 Tools / MIT — adapted for Yatma
import { describe, expect, it } from "vite-plus/test";

import type { Event } from "./events.ts";
import { BatchId, DeviceId, EventId, ProjectId, TaskId } from "./ids.ts";
import { foldEvents } from "./fold.ts";
import type { Task } from "./schemas.ts";
import { planUndo } from "./undo.ts";

const deviceId = DeviceId.make("device-1");
const user = { kind: "user" as const, deviceId };
const projectId = ProjectId.make("p_AAAAAAA1");
const taskId = TaskId.make("t_AAAAAAA1");

function eventId(n: number): EventId {
  return EventId.make(n.toString(32).toUpperCase().replaceAll(/[ILOU]/g, "V").padStart(26, "0"));
}

function envelope(id: number, at: string, batch?: string) {
  return {
    v: 1 as const,
    id: eventId(id),
    at,
    by: user,
    ...(batch !== undefined ? { batch: BatchId.make(batch) } : {}),
  };
}

function seedTask(title = "Original"): { readonly events: Event[]; readonly task: Task } {
  const events: Event[] = [
    {
      ...envelope(0, "2026-10-06T00:00:00.000Z"),
      type: "project.created",
      projectId,
      title: "App",
    },
    {
      ...envelope(1, "2026-10-06T01:00:00.000Z"),
      type: "task.created",
      taskId,
      projectId,
      title,
      status: "todo",
      quadrant: null,
      position: "n",
    },
  ];
  const folded = foldEvents(events);
  return { events, task: folded.tasks.get(taskId)! };
}

describe("planUndo", () => {
  it("reverts fields that still hold the batch values", () => {
    const { task } = seedTask("Original");
    const batch: Event[] = [
      {
        ...envelope(2, "2026-10-06T02:00:00.000Z", "batch1"),
        type: "task.updated",
        taskId,
        set: { title: "Changed" },
        prev: { title: "Original" },
      },
    ];
    const current = {
      projects: new Map(),
      tasks: new Map([[taskId, { ...task, title: "Changed", updatedAt: "2026-10-06T02:00:00.000Z" }]]),
      pages: new Map(),
      chats: new Map(),
    };
    const plan = planUndo(batch, current);
    expect(plan.reverts).toEqual([
      { type: "task.updated", taskId, set: { title: "Original" } },
    ]);
    expect(plan.skipped).toEqual([]);
  });

  it("skips fields changed since the batch", () => {
    const { task } = seedTask("Original");
    const batch: Event[] = [
      {
        ...envelope(2, "2026-10-06T02:00:00.000Z", "batch1"),
        type: "task.updated",
        taskId,
        set: { title: "Changed" },
        prev: { title: "Original" },
      },
    ];
    const current = {
      projects: new Map(),
      tasks: new Map([[taskId, { ...task, title: "Edited later" }]]),
      pages: new Map(),
      chats: new Map(),
    };
    const plan = planUndo(batch, current);
    expect(plan.reverts).toEqual([]);
    expect(plan.skipped).toEqual([
      { entityId: taskId, field: "title", reason: "changed_since" },
    ]);
  });

  it("soft-deletes entities created by the batch", () => {
    const batch: Event[] = [
      {
        ...envelope(2, "2026-10-06T02:00:00.000Z", "batch1"),
        type: "task.created",
        taskId,
        projectId,
        title: "New",
        status: "todo",
        quadrant: null,
        position: "t",
      },
    ];
    const task: Task = {
      id: taskId,
      projectId,
      title: "New",
      notes: "",
      dueDate: null,
      status: "todo",
      quadrant: null,
      position: "t",
      createdAt: "2026-10-06T02:00:00.000Z",
      createdBy: user,
      updatedAt: "2026-10-06T02:00:00.000Z",
      completedAt: null,
      deletedAt: null,
      lastReason: null,
    };
    const plan = planUndo(batch, {
      projects: new Map(),
      tasks: new Map([[taskId, task]]),
      pages: new Map(),
      chats: new Map(),
    });
    expect(plan.reverts).toEqual([
      {
        type: "task.updated",
        taskId,
        set: { deleted: true },
        fromCreate: true,
      },
    ]);
  });

  it("uses the earliest preimage for repeated writes and field provenance for away-and-back edits", () => {
    const { task } = seedTask("Original");
    const first = { ...envelope(2, "2026-10-06T02:00:00.000Z", "batch1"), type: "task.updated" as const, taskId, set: { title: "Batch title", notes: "Batch note" }, prev: { title: "Original", notes: "" } };
    const second = { ...envelope(3, "2026-10-06T03:00:00.000Z", "batch1"), type: "task.updated" as const, taskId, set: { title: "Final title" }, prev: { title: "Batch title" } };
    const later = eventId(4);
    const current = { projects: new Map(), tasks: new Map([[taskId, { ...task, title: "Original", notes: "Batch note" }]]), pages: new Map(), chats: new Map() };
    const latestWrites = new Map([[`task:${taskId}`, new Map([["title", later], ["notes", first.id]])]]);
    const plan = planUndo([first, second], current, latestWrites);
    expect(plan.reverts).toEqual([{ type: "task.updated", taskId, set: { notes: "" } }]);
    expect(plan.skipped).toEqual([{ entityId: taskId, field: "title", reason: "changed_since" }]);
  });

  it("keeps create undo semantics through batch updates and preserves a later edit", () => {
    const created = { ...envelope(2, "2026-10-06T02:00:00.000Z", "batch1"), type: "task.created" as const, taskId, projectId, title: "Created", status: "todo" as const, quadrant: null, position: "t" };
    const update = { ...envelope(3, "2026-10-06T03:00:00.000Z", "batch1"), type: "task.updated" as const, taskId, set: { title: "Updated" }, prev: { title: "Created" } };
    const { task } = seedTask();
    const current = { projects: new Map(), tasks: new Map([[taskId, { ...task, title: "Updated" }]]), pages: new Map(), chats: new Map() };
    expect(planUndo([created, update], current, new Map([[`task:${taskId}`, new Map([["title", update.id]])]])).reverts).toEqual([
      { type: "task.updated", taskId, set: { deleted: true }, fromCreate: true },
    ]);
    const outsideId = eventId(4);
    const preserved = planUndo([created], current, new Map([[`task:${taskId}`, new Map([["title", outsideId]])]]));
    expect(preserved.reverts).toEqual([]);
    expect(preserved.skipped).toEqual([{ entityId: taskId, field: "title", reason: "changed_since" }]);
  });

  it("uses the earliest value across repeated edits and skips only intervened fields", () => {
    const { task } = seedTask("Original");
    const first = {
      ...envelope(2, "2026-10-06T02:00:00.000Z", "recovery-batch"),
      type: "task.updated" as const,
      taskId,
      set: { title: "Draft", notes: "Batch note" },
      prev: { title: "Original", notes: "" },
    };
    const second = {
      ...envelope(3, "2026-10-06T03:00:00.000Z", "recovery-batch"),
      type: "task.updated" as const,
      taskId,
      set: { title: "Final" },
      prev: { title: "Draft" },
    };
    const outside = eventId(4);
    const plan = planUndo(
      [first, second],
      {
        projects: new Map(),
        tasks: new Map([[taskId, { ...task, title: "Final", notes: "Batch note" }]]),
        pages: new Map(),
        chats: new Map(),
      },
      new Map([[`task:${taskId}`, new Map([["title", outside], ["notes", first.id]])]]),
    );
    expect(plan.reverts).toEqual([{ type: "task.updated", taskId, set: { notes: "" } }]);
    expect(plan.skipped).toEqual([
      { entityId: taskId, field: "title", reason: "changed_since" },
    ]);
  });
});
