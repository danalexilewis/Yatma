import { DeviceId, ProjectId, TaskId, type Task } from "@yatma/core";
import { describe, expect, it } from "vite-plus/test";

import { listLocalTasks, localDevSystemPrompt, planLocalTaskChanges } from "./localDevTools";
import type { LocalDevWorkspace } from "./localDevTools";

const projectId = ProjectId.make("p_01234567");
const user = { kind: "user" as const, deviceId: DeviceId.make("device-1") };

function task(title: string): Task {
  return {
    id: TaskId.make("t_AAAAAAA1"),
    projectId,
    title,
    notes: "",
    dueDate: null,
    status: "todo",
    quadrant: null,
    position: "m",
    createdAt: "2026-12-02T00:00:00.000Z",
    createdBy: user,
    updatedAt: "2026-12-02T00:00:00.000Z",
    completedAt: null,
    deletedAt: null,
    lastReason: null,
  };
}

function workspace(tasks: readonly Task[] = []): LocalDevWorkspace {
  return {
    projects: new Map([[projectId, { id: projectId, title: "Sample project", color: null, archivedAt: null, createdAt: "2026-12-02T00:00:00.000Z", updatedAt: "2026-12-02T00:00:00.000Z" }]]),
    tasks: new Map(tasks.map((item) => [item.id, item])),
    pages: new Map(),
    chats: new Map(),
  };
}

describe("local task tools", () => {
  it("puts the open backlog in the prompt the model sees", () => {
    const prompt = localDevSystemPrompt(workspace([task("Welcome to Yatma")]));
    expect(prompt).toContain("Welcome to Yatma");
    expect(prompt).toContain("t_AAAAAAA1");
    expect(prompt).toContain("apply_changes");
  });

  it("lists open tasks and plans a create plus a completion", () => {
    const current = workspace([task("Welcome to Yatma")]);
    expect(listLocalTasks(current, {}).tasks.map((item) => item.title)).toEqual([
      "Welcome to Yatma",
    ]);
    const planned = planLocalTaskChanges(
      "Plan the afternoon",
      [
        { op: "create_task", title: "Cook", estimateMinutes: 60 },
        { op: "complete_task", taskId: "t_AAAAAAA1" },
      ],
      current.tasks,
    );
    expect("commands" in planned).toBe(true);
    if (!("commands" in planned)) return;
    expect(planned.commands[0]).toMatchObject({
      type: "task.create",
      input: { title: "Cook", estimateMinutes: 60, reason: "Plan the afternoon" },
    });
    expect(planned.commands[1]).toMatchObject({
      type: "task.update",
      input: { taskId: "t_AAAAAAA1", status: "done", reason: "Plan the afternoon" },
    });
  });
});
