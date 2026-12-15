import { describe, expect, it } from "vite-plus/test";

import {
  DeviceId,
  TaskId,
  emptyFolded,
  localCalendarDate,
  type FoldedEntities,
  type Task,
} from "@yatma/core";
import { formatReviewReceipt, parseReviewReceipt, selectReviewTasks } from "./taskReview";

const task: Task = {
  id: TaskId.make("t_AAAAAAA1"),
  projectId: null,
  title: "Write notes",
  notes: "",
  status: "todo",
  quadrant: null,
  position: "a",
  dueDate: null,
  createdAt: "2026-12-15T00:00:00.000Z",
  updatedAt: "2026-12-15T00:00:00.000Z",
  completedAt: null,
  deletedAt: null,
  lastReason: null,
  createdBy: { kind: "user", deviceId: DeviceId.make("device_123") },
};

describe("task review selection and receipts", () => {
  it("keeps more than 200 open tasks without duplicating their content in a clean receipt", () => {
    const tasks = Array.from({ length: 205 }, (_, i) => ({
      ...task,
      id: TaskId.make("t_" + String(i).padStart(8, "0")),
    }));
    const selected = selectReviewTasks(
      { ...emptyFolded(), tasks: new Map(tasks.map((t) => [t.id, t])) },
      "backlog",
    );
    expect(selected).toHaveLength(205);
    const text = formatReviewReceipt("backlog", selected, selected);
    expect(parseReviewReceipt(text)?.changed).toEqual([]);
    expect(text).not.toContain(task.title);
  });
  it("selects open backlog tasks and excludes completed or deleted tasks", () => {
    const folded: FoldedEntities = {
      ...emptyFolded(),
      tasks: new Map([
        [task.id, task],
        [
          TaskId.make("t_AAAAAAA2"),
          { ...task, id: TaskId.make("t_AAAAAAA2"), status: "done" as const },
        ],
        [
          TaskId.make("t_AAAAAAA3"),
          { ...task, id: TaskId.make("t_AAAAAAA3"), deletedAt: "2026-12-15T00:00:00.000Z" },
        ],
      ]),
    };
    expect(selectReviewTasks(folded, "backlog").map((item) => item.id)).toEqual([task.id]);
  });

  it("selects today's task-backed entries in day order and deduplicates references", () => {
    const date = localCalendarDate(new Date());
    const day = {
      id: `day-${date}`,
      date,
      timezone: "Pacific/Auckland",
      assembled: false,
      suppressedBreakOrigins: [],
      createdAt: "2026-12-15T00:00:00.000Z",
      updatedAt: "2026-12-15T00:00:00.000Z",
    };
    const entry = (id: string, position: string) => ({
      id,
      dayId: day.id,
      kind: "task" as const,
      taskId: task.id,
      title: task.title,
      allocationMinutes: 20,
      position,
      status: "pending" as const,
      origin: "manual",
      manual: true,
      carryOrder: null,
      preparation: false,
      resumeEntryId: null,
      createdAt: day.createdAt,
      updatedAt: day.updatedAt,
    });
    const folded: FoldedEntities = {
      ...emptyFolded(),
      tasks: new Map([[task.id, task]]),
      days: new Map([[day.id, day]]),
      dayEntries: new Map([
        ["later", entry("later", "b")],
        ["earlier", entry("earlier", "a")],
      ]),
    };
    expect(selectReviewTasks(folded, "today").map((item) => item.id)).toEqual([task.id]);
  });

  it("round trips a frozen versioned snapshot and rejects malformed or unknown receipts", () => {
    const edited = {
      ...task,
      title: "Write clearer notes",
      status: "done" as const,
      completedAt: "2026-12-15T01:00:00.000Z",
    };
    const receipt = formatReviewReceipt("backlog", [task], [edited]);
    expect(parseReviewReceipt(receipt)).toMatchObject({
      version: 1,
      scope: "backlog",
      counts: { total: 1, completed: 1, renamed: 1 },
      changed: [{ id: task.id, title: edited.title, status: "done" }],
    });
    expect(parseReviewReceipt("ordinary chat")).toBeNull();
    expect(parseReviewReceipt('x\n\n{"version":2}')).toBeNull();
  });
});
