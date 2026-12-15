import type { BatchCommand, Event, FoldedEntities, Task, TaskStatus } from "@yatma/core";
import {
  BatchId,
  ProjectId,
  SkillBody,
  SkillDescription,
  SkillId,
  SkillName,
  TaskId,
  REPLY_OUTPUT_FORMAT,
  buildContext,
  contextText,
  createSkillInstruction,
  findSkillByName,
  generateShortId,
  generateEventId,
  isCreateSkillTurn,
  isOpenTask,
  sortTasksByPosition,
} from "@yatma/core";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

import { localPlanningDay } from "../application/dailyStack";

export const LOCAL_DEV_MODEL_TOOLS = [
  {
    type: "function" as const,
    function: {
      name: "list_tasks",
      description:
        "List the tasks stored in Yatma on this device. Open tasks are the default. Use this when the person asks what is in their list.",
      parameters: {
        type: "object",
        properties: {
          status: { type: "string", enum: ["todo", "in_progress", "done", "cancelled"] },
          includeRecentDone: { type: "boolean" },
        },
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "apply_changes",
      description:
        "Create or update tasks stored in Yatma on this device. Call this when the person asks to add, change, complete, or schedule tasks.",
      parameters: {
        type: "object",
        required: ["reason", "ops"],
        properties: {
          reason: { type: "string" },
          ops: {
            type: "array",
            minItems: 1,
            items: {
              type: "object",
              required: ["op"],
              properties: {
                op: {
                  type: "string",
                  enum: ["create_task", "update_task", "start_task", "complete_task"],
                },
                taskId: { type: "string" },
                title: { type: "string" },
                notes: { type: "string" },
                status: { type: "string", enum: ["todo", "in_progress", "done", "cancelled"] },
                scheduledDate: { type: "string", description: "YYYY-MM-DD. Empty clears the date." },
                estimateMinutes: { type: "integer" },
                projectId: { type: "string" },
              },
            },
          },
        },
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "save_skill",
      description:
        "Save a reusable skill after the person agrees to the exact name, description, and body.",
      parameters: {
        type: "object",
        required: ["name", "description", "body", "reason"],
        properties: {
          name: { type: "string" },
          description: { type: "string" },
          body: { type: "string" },
          reason: { type: "string" },
        },
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "remove_skill",
      description: "Remove a saved skill by name after the person asks to forget it.",
      parameters: {
        type: "object",
        required: ["name", "reason"],
        properties: {
          name: { type: "string" },
          reason: { type: "string" },
        },
      },
    },
  },
];

const decodeTaskId = Schema.decodeUnknownOption(TaskId);
const decodeProjectId = Schema.decodeUnknownOption(ProjectId);

export type LocalDevWorkspace = {
  readonly projects: FoldedEntities["projects"];
  readonly tasks: FoldedEntities["tasks"];
  readonly pages: FoldedEntities["pages"];
  readonly chats: FoldedEntities["chats"];
  readonly skills: FoldedEntities["skills"];
};

type LocalOp = {
  readonly op?: string;
  readonly taskId?: string;
  readonly title?: string;
  readonly notes?: string;
  readonly status?: string;
  readonly scheduledDate?: string;
  readonly estimateMinutes?: number;
  readonly projectId?: string;
};

export type LocalDevWrite = {
  readonly batchId: string;
  readonly events: readonly Event[];
  readonly summary: string;
};

/** Instructions plus the same workspace text the Context tab renders. */
export function localDevSystemPrompt(
  workspace: LocalDevWorkspace,
  now = new Date(),
  userText = "",
): string {
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const built = buildContext({
    today: localPlanningDay(now, timezone),
    projects: workspace.projects,
    tasks: workspace.tasks,
    pages: workspace.pages,
    chats: workspace.chats,
    skills: workspace.skills,
    projectId: null,
    chatId: null,
    tokenBudget: 4000,
  });
  return [
    "You are Yatma. The workspace context below is the person's task list on this device. You can see it.",
    "When they ask to view, list, or plan tasks, answer from this context. Call list_tasks if you need the list again after a change.",
    "When they ask to add, update, complete, or schedule tasks, call apply_changes in this turn. Write the tasks. Do not tell them to copy a list into another app, and do not claim you cannot access Yatma.",
    "User skills in the workspace context are binding. When they state a preference they want kept, offer to save it with save_skill and wait for agreement.",
    "Cite tasks as markdown refs such as [Welcome to Yatma](task:t_XXXXXXXX).",
    REPLY_OUTPUT_FORMAT,
    "",
    "Workspace context:",
    contextText(built),
    ...(isCreateSkillTurn(userText) ? ["", createSkillInstruction()] : []),
  ].join("\n");
}

function taskLine(task: Task) {
  return {
    id: task.id,
    title: task.title,
    status: task.status,
    projectId: task.projectId,
    scheduledDate: task.scheduledDate ?? null,
    estimateMinutes: task.estimateMinutes ?? null,
    actualMinutes: task.actualMinutes ?? null,
  };
}

/** Open tasks, or a status filter, from the in-memory workspace. */
export function listLocalTasks(
  workspace: LocalDevWorkspace,
  input: { readonly status?: string; readonly includeRecentDone?: boolean },
) {
  let tasks = [...workspace.tasks.values()].filter((task) => task.deletedAt === null);
  if (isStatus(input.status)) {
    tasks = tasks.filter((task) => task.status === input.status);
  } else if (!input.includeRecentDone) {
    tasks = tasks.filter(isOpenTask);
  }
  const sorted = sortTasksByPosition(tasks);
  return { tasks: sorted.map(taskLine), total: sorted.length };
}

function isStatus(value: string | undefined): value is TaskStatus {
  return value === "todo" || value === "in_progress" || value === "done" || value === "cancelled";
}

function calendarDate(value: string | undefined): string | null | undefined {
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : undefined;
}

/** Turn one apply_changes payload into the batch commands the local writer already accepts. */
export function planLocalTaskChanges(
  reason: string,
  ops: readonly LocalOp[],
  tasks: ReadonlyMap<Task["id"], Task>,
): { readonly commands: BatchCommand[] } | { readonly error: string } {
  const cleanReason = reason.trim();
  if (cleanReason.length === 0 || cleanReason.length > 280) {
    return { error: "reason must be 1–280 characters" };
  }
  if (ops.length === 0 || ops.length > 20) return { error: "ops must contain 1–20 changes" };
  const commands: BatchCommand[] = [];
  for (const op of ops) {
    if (op.op === "create_task") {
      const title = op.title?.trim() ?? "";
      if (title.length === 0 || title.length > 200) return { error: "create_task needs a title" };
      const projectId = op.projectId ? decodeProjectId(op.projectId) : undefined;
      const scheduledDate = calendarDate(op.scheduledDate);
      if (op.scheduledDate !== undefined && scheduledDate === undefined) {
        return { error: "scheduledDate must be YYYY-MM-DD" };
      }
      const taskId = TaskId.make(generateShortId("t_"));
      commands.push({
        type: "task.create",
        taskId,
        input: {
          title,
          projectId: projectId && Option.isSome(projectId) ? projectId.value : null,
          reason: cleanReason,
          ...(op.notes?.trim() ? { notes: op.notes.trim() } : {}),
          ...(typeof op.estimateMinutes === "number" &&
          op.estimateMinutes > 0 &&
          op.estimateMinutes <= 1440
            ? { estimateMinutes: op.estimateMinutes }
            : {}),
          ...(scheduledDate !== undefined ? { scheduledDate } : {}),
        },
      });
      continue;
    }
    if (op.op !== "update_task" && op.op !== "start_task" && op.op !== "complete_task") {
      return { error: `unknown op: ${op.op ?? "missing"}` };
    }
    const taskId = decodeTaskId(op.taskId ?? "");
    if (Option.isNone(taskId) || !tasks.has(taskId.value)) {
      return { error: `unknown task: ${op.taskId ?? ""}` };
    }
    const status =
      op.op === "start_task" ? "in_progress" : op.op === "complete_task" ? "done" : op.status;
    if (op.op === "update_task" && status !== undefined && !isStatus(status)) {
      return { error: "status must be todo, in_progress, done, or cancelled" };
    }
    const scheduledDate = calendarDate(op.scheduledDate);
    if (op.scheduledDate !== undefined && scheduledDate === undefined) {
      return { error: "scheduledDate must be YYYY-MM-DD" };
    }
    commands.push({
      type: "task.update",
      input: {
        taskId: taskId.value,
        reason: cleanReason,
        ...(op.op === "update_task" && op.title?.trim() ? { title: op.title.trim() } : {}),
        ...(op.op === "update_task" && op.notes !== undefined ? { notes: op.notes } : {}),
        ...(isStatus(status) ? { status } : {}),
        ...(scheduledDate !== undefined ? { scheduledDate } : {}),
        ...(typeof op.estimateMinutes === "number" &&
        op.estimateMinutes > 0 &&
        op.estimateMinutes <= 1440
          ? { estimateMinutes: op.estimateMinutes }
          : {}),
      },
    });
  }
  return { commands };
}

function summarizeOps(ops: readonly LocalOp[]): string {
  const counts = new Map<string, number>();
  for (const op of ops) counts.set(op.op ?? "unknown", (counts.get(op.op ?? "unknown") ?? 0) + 1);
  return [...counts.entries()].map(([op, count]) => `${count} ${op}`).join(", ");
}

function asOps(value: unknown): LocalOp[] | null {
  if (!Array.isArray(value)) return null;
  return value.filter((entry): entry is LocalOp => typeof entry === "object" && entry !== null);
}

function asWorkspace(next: FoldedEntities | LocalDevWorkspace): LocalDevWorkspace {
  return {
    projects: next.projects,
    tasks: next.tasks,
    pages: next.pages,
    chats: next.chats,
    skills: next.skills,
  };
}

async function runLocalSkillTool(
  name: "save_skill" | "remove_skill",
  record: Record<string, unknown>,
  workspace: LocalDevWorkspace,
  executeLocalCommands: (
    commands: readonly BatchCommand[],
    context?: { readonly batchId?: BatchId },
  ) => Promise<{ readonly events: readonly Event[]; readonly folded: FoldedEntities } | void>,
  batchId: BatchId,
  onApplied?: (change: LocalDevWrite) => void,
): Promise<{ readonly content: string; readonly workspace: LocalDevWorkspace }> {
  const skillName = typeof record.name === "string" ? record.name : "";
  const reason = typeof record.reason === "string" ? record.reason : "";
  if (Option.isNone(Schema.decodeUnknownOption(SkillName)(skillName))) {
    return {
      content: JSON.stringify({
        error:
          "name must be lowercase letters, numbers, and hyphens, at most 64 characters, and cannot be create-skill",
      }),
      workspace,
    };
  }
  if (reason.trim().length === 0 || reason.trim().length > 280) {
    return { content: JSON.stringify({ error: "reason must be 1–280 characters" }), workspace };
  }
  let commands: BatchCommand[];
  if (name === "save_skill") {
    const description = typeof record.description === "string" ? record.description : "";
    const body = typeof record.body === "string" ? record.body : "";
    if (Option.isNone(Schema.decodeUnknownOption(SkillDescription)(description))) {
      return {
        content: JSON.stringify({ error: "description must be 1–120 characters" }),
        workspace,
      };
    }
    if (Option.isNone(Schema.decodeUnknownOption(SkillBody)(body))) {
      return { content: JSON.stringify({ error: "body must be 1–1000 characters" }), workspace };
    }
    const existing = findSkillByName(workspace.skills, skillName);
    commands = [
      {
        type: "skill.save",
        skillId: existing?.id ?? SkillId.make(generateShortId("sk_")),
        input: { name: skillName, description, body, reason: reason.trim() },
      },
    ];
  } else {
    const existing = findSkillByName(workspace.skills, skillName);
    if (!existing) {
      return { content: JSON.stringify({ error: `skill not found: ${skillName}` }), workspace };
    }
    commands = [{ type: "skill.remove", skillId: existing.id, reason: reason.trim() }];
  }
  try {
    const result = await executeLocalCommands(commands, { batchId });
    const events = result?.events ?? [];
    if (events.length > 0) onApplied?.({ batchId, events, summary: name });
    return {
      content: JSON.stringify({ ok: true, summary: name, eventCount: events.length }),
      workspace: result?.folded ? asWorkspace(result.folded) : workspace,
    };
  } catch (cause) {
    return {
      content: JSON.stringify({
        error: cause instanceof Error ? cause.message : "Could not save the skill.",
      }),
      workspace,
    };
  }
}

/** Run one model tool against the device workspace. Writes go through the local batch writer. */
export async function runLocalDevTool(
  name: string,
  args: unknown,
  workspace: LocalDevWorkspace,
  executeLocalCommands: (
    commands: readonly BatchCommand[],
    context?: { readonly batchId?: BatchId },
  ) => Promise<{ readonly events: readonly Event[]; readonly folded: FoldedEntities } | void>,
  onApplied?: (change: LocalDevWrite) => void,
  batchId = BatchId.make(`local:${generateEventId()}`),
): Promise<{ readonly content: string; readonly workspace: LocalDevWorkspace }> {
  const record = typeof args === "object" && args !== null ? (args as Record<string, unknown>) : {};
  if (name === "list_tasks") {
    const status = typeof record.status === "string" ? record.status : undefined;
    return {
      content: JSON.stringify(
        listLocalTasks(workspace, {
          ...(status ? { status } : {}),
          includeRecentDone: record.includeRecentDone === true,
        }),
      ),
      workspace,
    };
  }
  if (name === "save_skill" || name === "remove_skill") {
    return runLocalSkillTool(name, record, workspace, executeLocalCommands, batchId, onApplied);
  }
  if (name !== "apply_changes") {
    return { content: JSON.stringify({ error: `unknown tool: ${name}` }), workspace };
  }
  const reason = typeof record.reason === "string" ? record.reason : "";
  const ops = asOps(record.ops);
  if (!ops) return { content: JSON.stringify({ error: "reason and ops required" }), workspace };
  const planned = planLocalTaskChanges(reason, ops, workspace.tasks);
  if ("error" in planned) return { content: JSON.stringify(planned), workspace };
  try {
    const result = await executeLocalCommands(planned.commands, { batchId });
    const events = result?.events ?? [];
    const summary = summarizeOps(ops);
    if (events.length > 0) onApplied?.({ batchId, events, summary });
    const next = result?.folded ?? workspace;
    const created = events.flatMap((event) =>
      event.type === "task.created" ? [{ id: event.taskId, title: event.title }] : [],
    );
    return {
      content: JSON.stringify({ ok: true, summary, created, eventCount: events.length }),
      workspace: {
        projects: next.projects,
        tasks: next.tasks,
        pages: next.pages,
        chats: next.chats,
        skills: next.skills,
      },
    };
  } catch (cause) {
    return {
      content: JSON.stringify({
        error: cause instanceof Error ? cause.message : "Could not apply the changes.",
      }),
      workspace,
    };
  }
}
