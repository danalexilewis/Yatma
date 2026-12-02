import { DeviceId, ProjectId, TaskId, emptyFolded, type Task } from "@yatma/core";
import { describe, expect, it } from "vite-plus/test";

import {
  listLocalTasks,
  localDevSystemPrompt,
  planLocalTaskChanges,
  runLocalDevTool,
} from "./localDevTools";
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
    projects: new Map([
      [
        projectId,
        {
          id: projectId,
          title: "Sample project",
          color: null,
          archivedAt: null,
          createdAt: "2026-12-02T00:00:00.000Z",
          updatedAt: "2026-12-02T00:00:00.000Z",
        },
      ],
    ]),
    tasks: new Map(tasks.map((item) => [item.id, item])),
    pages: new Map(),
    chats: new Map(),
    skills: new Map(),
  };
}

describe("local task tools", () => {
  it("puts the open backlog in the prompt the model sees", () => {
    const prompt = localDevSystemPrompt(workspace([task("Welcome to Yatma")]));
    expect(prompt).toContain("Welcome to Yatma");
    expect(prompt).toContain("t_AAAAAAA1");
    expect(prompt).toContain("apply_changes");
    expect(prompt).toContain("save_skill");
  });

  it("includes saved skill bodies and injects create-skill only on that turn", () => {
    const current = workspace();
    const skills = new Map(current.skills);
    skills.set("sk_AAAAAAA1" as never, {
      id: "sk_AAAAAAA1" as never,
      name: "evenings",
      description: "Protects evenings. Use when scheduling.",
      body: "Leave evenings free for family.",
      createdAt: "2026-12-02T00:00:00.000Z",
      updatedAt: "2026-12-02T00:00:00.000Z",
      lastReason: null,
    });
    const ordinary = localDevSystemPrompt(
      { ...current, skills },
      new Date("2026-12-02T00:00:00.000Z"),
      "plan today",
    );
    expect(ordinary).toContain("Leave evenings free for family.");
    expect(ordinary).not.toContain("Call save_skill only after they agree");
    const create = localDevSystemPrompt(
      { ...current, skills },
      new Date("2026-12-02T00:00:00.000Z"),
      "/create-skill",
    );
    expect(create).toContain("Call save_skill only after they agree");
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

  it("saves a skill through the local writer and rejects an over-length body", async () => {
    const current = workspace();
    const saved = await runLocalDevTool(
      "save_skill",
      {
        name: "evenings",
        description: "Protects evenings. Use when scheduling.",
        body: "Leave evenings free.",
        reason: "Agreed",
      },
      current,
      async () => ({ events: [], folded: { ...emptyFolded(), ...current } }),
    );
    expect(JSON.parse(saved.content)).toMatchObject({ ok: true, summary: "save_skill" });

    const rejected = await runLocalDevTool(
      "save_skill",
      {
        name: "evenings",
        description: "Protects evenings. Use when scheduling.",
        body: "x".repeat(1001),
        reason: "Agreed",
      },
      current,
      async () => {
        throw new Error("should not write");
      },
    );
    expect(JSON.parse(rejected.content).error).toContain("1000");
  });
});
