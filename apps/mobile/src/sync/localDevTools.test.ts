import {
  BatchId,
  type BatchCommand,
  DeviceId,
  ProjectId,
  TaskId,
  emptyFolded,
  type Task,
} from "@yatma/core";
import { describe, expect, it } from "vite-plus/test";

import { localDevSystemPrompt } from "./localDevTools";
import { createWorkspaceMcp } from "./workspaceMcp";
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

  it("expands only the exact planning command", () => {
    const prompt = (text: string) => localDevSystemPrompt(workspace(), new Date(), text);
    expect(prompt("/plan-today with two hours")).toContain("Skill plan-today:");
    expect(prompt("/plan-today-extra")).not.toContain("Skill plan-today:");
    expect(prompt("plan today")).not.toContain("Skill plan-today:");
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

  it("lists open tasks and plans a create plus a completion", async () => {
    const current = workspace([task("Welcome to Yatma")]);
    let commands: readonly BatchCommand[] = [];
    const mcp = createWorkspaceMcp({
      workspace: current,
      batchId: BatchId.make("local:test"),
      execute: async (plan) => {
        commands = plan(current);
      },
    });
    const list = await mcp["tools/call"]({ name: "list_tasks" });
    expect(list.structuredContent).toMatchObject({ tasks: [{ title: "Welcome to Yatma" }] });
    const write = await mcp["tools/call"]({
      name: "apply_changes",
      arguments: {
        reason: "Plan the afternoon",
        ops: [
          { op: "create_task", title: "Cook", estimateMinutes: 60 },
          { op: "complete_task", taskId: "t_AAAAAAA1" },
        ],
      },
    });
    expect(write.isError).toBe(false);
    expect(commands[0]).toMatchObject({
      type: "task.create",
      input: { title: "Cook", estimateMinutes: 60, reason: "Plan the afternoon" },
    });
    expect(commands[1]).toMatchObject({
      type: "task.update",
      input: { taskId: "t_AAAAAAA1", status: "done", reason: "Plan the afternoon" },
    });
  });

  it("saves a skill through the local writer and rejects an over-length body", async () => {
    const current = workspace();
    let writes = 0;
    const mcp = createWorkspaceMcp({
      workspace: current,
      batchId: BatchId.make("local:test"),
      execute: async (plan) => {
        expect(plan(current)[0]).toMatchObject({ type: "skill.save" });
        writes++;
        return { events: [], folded: { ...emptyFolded(), ...current } };
      },
    });
    const input = {
      name: "evenings",
      description: "Protects evenings. Use when scheduling.",
      body: "Leave evenings free.",
      reason: "Agreed",
    };
    const saved = await mcp["tools/call"]({ name: "save_skill", arguments: input });
    expect(saved.structuredContent).toMatchObject({ ok: true, summary: "save_skill" });
    const rejected = await mcp["tools/call"]({
      name: "save_skill",
      arguments: { ...input, body: "x".repeat(1001) },
    });
    expect(rejected.isError).toBe(true);
    expect(rejected.structuredContent).toMatchObject({ error: expect.stringContaining("1000") });
    expect(writes).toBe(1);
  });
});
