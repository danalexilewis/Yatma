// Copyright (c) T3 Tools / MIT — adapted for Yatma
import {
  type Actor,
  type ApplyChangeOp,
  type BatchId,
  type BatchCommand,
  type Chat,
  type ChatDeliverable,
  type ChatId,
  type Event,
  type Page,
  type PageId,
  type Project,
  type Skill,
  type ProjectId,
  type SyncPushResult,
  type Task,
  type TaskId,
  type PrioritisationMethod,
  BatchId as BatchIdSchema,
  ChatId as ChatIdSchema,
  PageId as PageIdSchema,
  PresentDeliverableTool,
  SkillBody,
  SkillDescription,
  SkillId as SkillIdSchema,
  SkillName,
  ProjectId as ProjectIdSchema,
  TaskId as TaskIdSchema,
  findDeliverable,
  findSkillByName,
  generateEventId,
  latestWritesFromEvents,
  generateShortId,
  MAX_TURN_DELIVERABLES,
  presentDeliverable as acceptDeliverable,
  isOpenTask,
  planOpenPrioritisation,
  resolvedApprovedMethods,
  planCreate,
  planProjectCreate,
  planProjectUpdate,
  planUndo,
  planUpdate,
  sortTasksByPosition,
  taskTimingSummary,
} from "@yatma/core";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import { AgentToolkit } from "@yatma/core";
import * as Tool from "effect/ai/Tool";
import * as Schema from "effect/Schema";

import * as EventStore from "../eventStore.ts";
import type { MutationService } from "../application/mutations.ts";

export { readDay, planDay } from "./dailyPlanning.ts";

/** Resolve a shared schema tool by its provider-facing name. */
export function getToolkitTool(name: string): Tool.Any | undefined {
  return Object.entries(AgentToolkit.tools).find(([toolName]) => toolName === name)?.[1];
}

export type ToolActorContext = {
  readonly actor: Actor;
  readonly batchId: BatchId;
  readonly nowIso: string;
  readonly mutations?: MutationService;
};

export type ListTasksInput = {
  projectId?: ProjectId | null;
  status?: Task["status"];
  quadrant?: Task["quadrant"];
  includeRecentDone?: boolean;
  limit?: number;
  offset?: number;
};

export type SearchHit =
  | { readonly kind: "task"; readonly id: TaskId; readonly title: string; readonly snippet: string }
  | { readonly kind: "page"; readonly id: PageId; readonly title: string; readonly snippet: string }
  | {
      readonly kind: "chat";
      readonly id: ChatId;
      readonly title: string | null;
      readonly snippet: string;
    };

export type ReadResult =
  | { readonly kind: "project"; readonly project: Project; readonly tasks: readonly Task[] }
  | { readonly kind: "task"; readonly task: Task; readonly history: readonly Event[] }
  | { readonly kind: "page"; readonly page: Page }
  | {
      readonly kind: "chat";
      readonly chatId: ChatId;
      readonly title: string | null;
      readonly summary: string | null;
    };

export type ApplyChangesSuccess = {
  readonly batchId: BatchId;
  readonly events: readonly Event[];
  readonly summary: string;
};

export type WritePageSuccess = {
  readonly page: Page;
  readonly events: readonly Event[];
};

export type ToolFailure = { readonly _tag: "ToolFailure"; readonly message: string };

function fail(message: string): ToolFailure {
  return { _tag: "ToolFailure", message };
}

/** Stamp server-assigned seq onto events that were accepted in a push. */
function attachAssignedSeqs(events: readonly Event[], result: SyncPushResult): Event[] {
  const seqById = new Map(result.assigned.map((row) => [row.id, row.seq]));
  return events
    .filter((event) => seqById.has(event.id))
    .map((event) => ({ ...event, seq: seqById.get(event.id)! }));
}

/** List open (or filtered) tasks in global priority order. */
export const listTasks = Effect.fn("AgentTools.listTasks")(function* (input: ListTasksInput = {}) {
  const folded = yield* EventStore.loadFolded;
  let tasks = [...folded.tasks.values()].filter((task) => task.deletedAt === null);
  if (input.projectId !== undefined) {
    tasks = tasks.filter((task) => task.projectId === input.projectId);
  }
  if (input.status) {
    tasks = tasks.filter((task) => task.status === input.status);
  }
  if (input.quadrant !== undefined) {
    tasks = tasks.filter((task) => task.quadrant === input.quadrant);
  }
  if (input.status === undefined && !input.includeRecentDone) {
    tasks = tasks.filter(isOpenTask);
  }
  const sorted = sortTasksByPosition(tasks);
  const limit = input.limit ?? 100;
  const offset = input.offset ?? 0;
  const tasksPage = sorted.slice(offset, offset + limit);
  const nextOffset = offset + tasksPage.length < sorted.length ? offset + tasksPage.length : null;
  return { tasks: tasksPage, total: sorted.length, nextOffset };
});

/** FTS5 search over tasks, pages, and chat summaries. */
export const search = Effect.fn("AgentTools.search")(function* (input: {
  readonly query: string;
  readonly limit?: number;
}) {
  const folded = yield* EventStore.loadFolded;
  const rows = yield* EventStore.searchFts(input.query);
  const limit = input.limit ?? 20;
  const hits: SearchHit[] = [];
  for (const row of rows) {
    if (hits.length >= limit) break;
    if (row.kind === "task") {
      const id = TaskIdSchema.make(row.entity_id);
      const task = folded.tasks.get(id);
      hits.push({
        kind: "task",
        id,
        title: task?.title ?? row.title,
        snippet: task?.notes?.slice(0, 120) ?? row.title,
      });
      continue;
    }
    if (row.kind === "page") {
      const id = PageIdSchema.make(row.entity_id);
      const page = folded.pages.get(id);
      hits.push({
        kind: "page",
        id,
        title: page?.title ?? row.title,
        snippet: page?.body?.slice(0, 120) ?? row.title,
      });
      continue;
    }
    if (row.kind === "chat") {
      const id = ChatIdSchema.make(row.entity_id);
      const chat = folded.chats.get(id);
      hits.push({
        kind: "chat",
        id,
        title: chat?.title ?? null,
        snippet: chat?.summary ?? row.title,
      });
    }
  }
  return { hits };
});

/** Read a task (+ history), page, or chat summary. */
export const read = Effect.fn("AgentTools.read")(function* (
  input:
    | { readonly kind: "project"; readonly projectId: ProjectId }
    | { readonly kind: "task"; readonly taskId: TaskId }
    | { readonly kind: "page"; readonly pageId: PageId }
    | { readonly kind: "chat"; readonly chatId: ChatId },
) {
  const folded = yield* EventStore.loadFolded;
  if (input.kind === "project") {
    const project = folded.projects.get(input.projectId);
    if (!project) return fail(`project not found: ${input.projectId}`);
    const tasks = sortTasksByPosition([...folded.tasks.values()]).filter(
      (task) => task.projectId === project.id && task.deletedAt === null,
    );
    return { kind: "project" as const, project, tasks } satisfies ReadResult;
  }
  if (input.kind === "task") {
    const task = folded.tasks.get(input.taskId);
    if (!task) return fail(`task not found: ${input.taskId}`);
    const history = yield* EventStore.eventsForEntity(input.taskId);
    return { kind: "task" as const, task, history } satisfies ReadResult;
  }
  if (input.kind === "page") {
    const page = folded.pages.get(input.pageId);
    if (!page) return fail(`page not found: ${input.pageId}`);
    return { kind: "page" as const, page } satisfies ReadResult;
  }
  const chat = folded.chats.get(input.chatId);
  if (!chat) return fail(`chat not found: ${input.chatId}`);
  return {
    kind: "chat" as const,
    chatId: input.chatId,
    title: chat.title,
    summary: chat.summary,
  } satisfies ReadResult;
});

type PlannedEvent =
  | { readonly kind: "event"; readonly event: Event }
  | { readonly kind: "noop"; readonly label: string };

function summarizeOps(ops: readonly ApplyChangeOp[], eventCount: number): string {
  const counts = {
    create_task: 0,
    update_task: 0,
    start_task: 0,
    complete_task: 0,
    create_project: 0,
    update_project: 0,
    undo_batch: 0,
  };
  for (const op of ops) {
    counts[op.op] += 1;
  }
  const parts = Object.entries(counts)
    .filter(([, n]) => n > 0)
    .map(([op, n]) => `${n} ${op}`);
  return parts.length > 0
    ? `${parts.join(", ")} → ${eventCount} event${eventCount === 1 ? "" : "s"}`
    : "No changes";
}

function prevFromTask(task: Task, set: Record<string, unknown>): Record<string, unknown> {
  const prev: Record<string, unknown> = {};
  for (const key of Object.keys(set)) {
    if (key === "deleted") {
      prev.deleted = task.deletedAt !== null;
    } else if (key === "actualMinutes" || key === "estimateMinutes") {
      prev[key] = task[key] ?? null;
    } else {
      prev[key] = task[key as keyof Task];
    }
  }
  return prev;
}

function prevFromProject(project: Project, set: Record<string, unknown>): Record<string, unknown> {
  const prev: Record<string, unknown> = {};
  for (const key of Object.keys(set)) {
    if (key === "archived") {
      prev.archived = project.archivedAt !== null;
    } else {
      prev[key] = project[key as keyof Project];
    }
  }
  return prev;
}

/**
 * Plan and append one apply_changes batch via core rules → EventStore.
 * All-or-nothing: any planning failure writes nothing.
 */
export const applyChanges = Effect.fn("AgentTools.applyChanges")(function* (
  input: { readonly reason: string; readonly ops: readonly ApplyChangeOp[] },
  ctx: ToolActorContext,
) {
  if (input.ops.length === 0) return fail("ops must be non-empty");
  if (ctx.mutations && input.ops.some((op) => op.op === "undo_batch") && input.ops.length !== 1) {
    return fail("undo_batch must be the only operation in a mutation-backed batch");
  }

  const folded = yield* EventStore.loadFolded;
  let tasks = [...folded.tasks.values()];
  let projects = [...folded.projects.values()];
  const planned: PlannedEvent[] = [];

  for (const op of input.ops) {
    if (op.op === "create_task") {
      const result = planCreate(
        tasks,
        {
          title: op.title,
          notes: op.notes,
          projectId: op.projectId ?? null,
          reason: input.reason,
        },
        ctx.actor,
      );
      if (Result.isFailure(result)) return fail(result.failure._tag);
      const taskId = TaskIdSchema.make(generateShortId("t_"));
      const created: Event = {
        v: 1,
        type: "task.created",
        id: generateEventId(),
        at: ctx.nowIso,
        by: ctx.actor,
        reason: input.reason,
        batch: ctx.batchId,
        taskId,
        projectId: result.success.projectId,
        title: result.success.title,
        notes: result.success.notes,
        ...(op.estimateMinutes !== undefined ? { estimateMinutes: op.estimateMinutes } : {}),
        status: result.success.status,
        quadrant: result.success.quadrant,
        position: result.success.position,
      };
      planned.push({ kind: "event", event: created });
      tasks = [
        ...tasks,
        {
          id: taskId,
          projectId: result.success.projectId,
          title: result.success.title,
          notes: result.success.notes,
          ...(op.estimateMinutes !== undefined ? { estimateMinutes: op.estimateMinutes } : {}),
          dueDate: null,
          status: result.success.status,
          quadrant: result.success.quadrant,
          position: result.success.position,
          createdAt: ctx.nowIso,
          createdBy: ctx.actor,
          updatedAt: ctx.nowIso,
          completedAt: null,
          deletedAt: null,
          lastReason: input.reason,
        },
      ];
      continue;
    }

    if (op.op === "update_task" || op.op === "start_task" || op.op === "complete_task") {
      const taskId = op.taskId;
      const updateInput =
        op.op === "start_task"
          ? { taskId, status: "in_progress" as const, reason: input.reason }
          : op.op === "complete_task"
            ? { taskId, status: "done" as const, actualMinutes: op.actualMinutes, reason: input.reason }
            : {
                taskId: op.taskId,
                title: op.title,
                notes: op.notes,
                estimateMinutes: op.estimateMinutes,
                actualMinutes: op.actualMinutes,
                status: op.status,
                quadrant: op.quadrant,
                placement: op.placement,
                projectId: op.projectId,
                deleted: op.deleted,
                reason: input.reason,
              };
      const result = planUpdate(tasks, updateInput, ctx.actor);
      if (Result.isFailure(result)) return fail(result.failure._tag);
      if (result.success.kind === "noop") {
        planned.push({ kind: "noop", label: `noop ${taskId}` });
        continue;
      }
      const plannedUpdate = result.success;
      if (
        plannedUpdate.set.status === "done" &&
        plannedUpdate.next.actualMinutes == null &&
        taskTimingSummary(tasks).remaining > 0
      ) {
        return fail(
          `Training mode requires actualMinutes for ${taskId}. Ask the person for total minutes worked before retrying this batch.`,
        );
      }
      const current = tasks.find((task) => task.id === taskId)!;
      const set = plannedUpdate.set as Record<string, unknown>;
      const updated: Event = {
        v: 1,
        type: "task.updated",
        id: generateEventId(),
        at: ctx.nowIso,
        by: ctx.actor,
        reason: input.reason,
        batch: ctx.batchId,
        taskId,
        set: plannedUpdate.set,
        prev: prevFromTask(current, set) as never,
      };
      planned.push({ kind: "event", event: updated });
      tasks = tasks.map((task) => (task.id === taskId ? plannedUpdate.next : task));
      continue;
    }

    if (op.op === "create_project") {
      const result = planProjectCreate(
        projects,
        { title: op.title, color: op.color, reason: input.reason },
        ctx.actor,
      );
      if (Result.isFailure(result)) return fail(result.failure._tag);
      const projectId = ProjectIdSchema.make(generateShortId("p_"));
      const created: Event = {
        v: 1,
        type: "project.created",
        id: generateEventId(),
        at: ctx.nowIso,
        by: ctx.actor,
        reason: input.reason,
        batch: ctx.batchId,
        projectId,
        title: result.success.title,
        color: result.success.color,
      };
      planned.push({ kind: "event", event: created });
      projects = [
        ...projects,
        {
          id: projectId,
          title: result.success.title,
          color: result.success.color,
          archivedAt: null,
          createdAt: ctx.nowIso,
          updatedAt: ctx.nowIso,
        },
      ];
      continue;
    }

    if (op.op === "update_project") {
      const result = planProjectUpdate(
        projects,
        {
          projectId: op.projectId,
          title: op.title,
          color: op.color,
          archived: op.archived,
          reason: input.reason,
        },
        ctx.actor,
      );
      if (Result.isFailure(result)) return fail(result.failure._tag);
      if (result.success.kind === "noop") {
        planned.push({ kind: "noop", label: `noop ${op.projectId}` });
        continue;
      }
      const plannedProject = result.success;
      const current = projects.find((project) => project.id === op.projectId)!;
      const set = plannedProject.set as Record<string, unknown>;
      const updated: Event = {
        v: 1,
        type: "project.updated",
        id: generateEventId(),
        at: ctx.nowIso,
        by: ctx.actor,
        reason: input.reason,
        batch: ctx.batchId,
        projectId: op.projectId,
        set: plannedProject.set,
        prev: prevFromProject(current, set) as never,
      };
      planned.push({ kind: "event", event: updated });
      projects = projects.map((project) =>
        project.id === op.projectId ? plannedProject.next : project,
      );
      continue;
    }

    // undo_batch
    const batchEvents = yield* EventStore.eventsForBatch(op.batchId);
    if (batchEvents.length === 0) return fail(`batch not found: ${op.batchId}`);
    const undo = planUndo(
      batchEvents,
      {
        ...folded,
        projects: new Map(projects.map((project) => [project.id, project])),
        tasks: new Map(tasks.map((task) => [task.id, task])),
        pages: folded.pages,
        chats: folded.chats,
      },
      latestWritesFromEvents(folded.events),
    );
    for (const revert of undo.reverts) {
      if (revert.type === "review.updated") {
        const current = folded.reviewItems.get(revert.itemId);
        if (!current) continue;
        const prev = Object.fromEntries(
          Object.keys(revert.set).map((key) => [key, Reflect.get(current, key)]),
        );
        planned.push({
          kind: "event",
          event: {
            v: 1,
            type: "review.updated",
            id: generateEventId(),
            at: ctx.nowIso,
            by: ctx.actor,
            batch: ctx.batchId,
            undoes: BatchIdSchema.make(op.batchId),
            itemId: revert.itemId,
            set: revert.set,
            prev,
          },
        });
      } else if (revert.type === "stackTemplate.saved") {
        planned.push({
          kind: "event",
          event: {
            v: 1,
            type: "stackTemplate.saved",
            id: generateEventId(),
            at: ctx.nowIso,
            by: ctx.actor,
            batch: ctx.batchId,
            undoes: BatchIdSchema.make(op.batchId),
            template: revert.template,
            prev: folded.stackTemplates.get(revert.template.id) ?? null,
          },
        });
      } else if (revert.type === "workInterval.updated") {
        const interval = folded.workIntervals.get(revert.intervalId);
        if (!interval) continue;
        planned.push({
          kind: "event",
          event: {
            v: 1,
            type: "workInterval.updated",
            id: generateEventId(),
            at: ctx.nowIso,
            by: ctx.actor,
            batch: ctx.batchId,
            undoes: BatchIdSchema.make(op.batchId),
            intervalId: revert.intervalId,
            set: revert.set,
            prev: { correctedSeconds: interval.correctedSeconds },
          },
        });
      } else if (revert.type === "day.updated") {
        planned.push({
          kind: "event",
          event: {
            v: 1,
            type: "day.updated",
            id: generateEventId(),
            at: ctx.nowIso,
            by: ctx.actor,
            batch: ctx.batchId,
            undoes: BatchIdSchema.make(op.batchId),
            dayId: revert.dayId,
            set: revert.set,
            prev: { suggestionOrder: folded.days.get(revert.dayId)?.suggestionOrder ?? [] },
          },
        });
      } else if (revert.type === "dayEntry.updated") {
        const entry = folded.dayEntries.get(revert.entryId);
        if (!entry) continue;
        const prev = Object.fromEntries(
          Object.keys(revert.set).map((key) => [key, entry[key as keyof typeof entry]]),
        );
        planned.push({
          kind: "event",
          event: {
            v: 1,
            type: "dayEntry.updated",
            id: generateEventId(),
            at: ctx.nowIso,
            by: ctx.actor,
            batch: ctx.batchId,
            undoes: BatchIdSchema.make(op.batchId),
            entryId: revert.entryId,
            set: revert.set,
            prev,
          },
        });
      } else if (revert.type === "stackPreferences.updated") {
        const preferences = folded.stackPreferences.get("default");
        if (!preferences) continue;
        const prev = Object.fromEntries(
          Object.keys(revert.set).map((key) => [key, preferences[key as keyof typeof preferences]]),
        );
        planned.push({
          kind: "event",
          event: {
            v: 1,
            type: "stackPreferences.updated",
            id: generateEventId(),
            at: ctx.nowIso,
            by: ctx.actor,
            batch: ctx.batchId,
            undoes: BatchIdSchema.make(op.batchId),
            set: revert.set,
            prev,
          },
        });
      } else if (revert.type === "task.updated") {
        const current = tasks.find((task) => task.id === revert.taskId);
        if (!current) continue;
        const set = revert.set as Record<string, unknown>;
        const event: Event = {
          v: 1,
          type: "task.updated",
          id: generateEventId(),
          at: ctx.nowIso,
          by: ctx.actor,
          reason: input.reason,
          batch: ctx.batchId,
          undoes: BatchIdSchema.make(op.batchId),
          taskId: revert.taskId,
          set: revert.set,
          prev: prevFromTask(current, set) as never,
        };
        planned.push({ kind: "event", event });
        const plannedUpdate = planUpdate(
          tasks,
          { taskId: revert.taskId, ...revert.set, reason: input.reason },
          ctx.actor,
        );
        if (Result.isSuccess(plannedUpdate) && plannedUpdate.success.kind === "update") {
          const nextTask = plannedUpdate.success.next;
          tasks = tasks.map((task) => (task.id === revert.taskId ? nextTask : task));
        }
      } else if (revert.type === "project.updated") {
        const current = projects.find((project) => project.id === revert.projectId);
        if (!current) continue;
        const set = revert.set as Record<string, unknown>;
        const event: Event = {
          v: 1,
          type: "project.updated",
          id: generateEventId(),
          at: ctx.nowIso,
          by: ctx.actor,
          reason: input.reason,
          batch: ctx.batchId,
          undoes: BatchIdSchema.make(op.batchId),
          projectId: revert.projectId,
          set: revert.set,
          prev: prevFromProject(current, set) as never,
        };
        planned.push({ kind: "event", event });
        const plannedUpdate = planProjectUpdate(
          projects,
          { projectId: revert.projectId, ...revert.set, reason: input.reason },
          ctx.actor,
        );
        if (Result.isSuccess(plannedUpdate) && plannedUpdate.success.kind === "update") {
          const nextProject = plannedUpdate.success.next;
          projects = projects.map((project) =>
            project.id === revert.projectId ? nextProject : project,
          );
        }
      } else if (revert.type === "page.updated") {
        const page = folded.pages.get(revert.pageId);
        if (!page) continue;
        const set = revert.set as Record<string, unknown>;
        const prev: Record<string, unknown> = {};
        for (const key of Object.keys(set)) {
          if (key === "deleted") prev.deleted = page.deletedAt !== null;
          else prev[key] = page[key as keyof Page];
        }
        planned.push({
          kind: "event",
          event: {
            v: 1,
            type: "page.updated",
            id: generateEventId(),
            at: ctx.nowIso,
            by: ctx.actor,
            reason: input.reason,
            batch: ctx.batchId,
            undoes: BatchIdSchema.make(op.batchId),
            pageId: revert.pageId,
            set: revert.set,
            prev: prev as never,
          },
        });
      } else if (revert.type === "chat.updated") {
        const chat = folded.chats.get(revert.chatId);
        if (!chat) continue;
        const set = revert.set as Record<string, unknown>;
        const prev: Record<string, unknown> = {};
        for (const key of Object.keys(set)) {
          prev[key] = chat[key as keyof Chat];
        }
        planned.push({
          kind: "event",
          event: {
            v: 1,
            type: "chat.updated",
            id: generateEventId(),
            at: ctx.nowIso,
            by: ctx.actor,
            reason: input.reason,
            batch: ctx.batchId,
            undoes: BatchIdSchema.make(op.batchId),
            chatId: revert.chatId,
            set: revert.set,
            prev: prev as never,
          },
        });
      } else if (revert.type === "skill.saved") {
        const current = folded.skills.get(revert.skillId);
        planned.push({
          kind: "event",
          event: {
            v: 1,
            type: "skill.saved",
            id: generateEventId(),
            at: ctx.nowIso,
            by: ctx.actor,
            reason: input.reason,
            batch: ctx.batchId,
            undoes: BatchIdSchema.make(op.batchId),
            skillId: revert.skillId,
            name: revert.name,
            description: revert.description,
            body: revert.body,
            prev: current
              ? { name: current.name, description: current.description, body: current.body }
              : null,
          },
        });
      } else if (revert.type === "skill.removed") {
        const current = folded.skills.get(revert.skillId);
        if (!current) continue;
        planned.push({
          kind: "event",
          event: {
            v: 1,
            type: "skill.removed",
            id: generateEventId(),
            at: ctx.nowIso,
            by: ctx.actor,
            reason: input.reason,
            batch: ctx.batchId,
            undoes: BatchIdSchema.make(op.batchId),
            skillId: revert.skillId,
            prev: { name: current.name, description: current.description, body: current.body },
          },
        });
      }
    }
  }

  const events = planned
    .filter(
      (item): item is { readonly kind: "event"; readonly event: Event } => item.kind === "event",
    )
    .map((item) => item.event);

  if (events.length === 0) {
    return {
      batchId: ctx.batchId,
      events: [],
      summary: "No changes",
    } satisfies ApplyChangesSuccess;
  }

  if (ctx.mutations) {
    const commands: BatchCommand[] = events.map((event) => {
      switch (event.type) {
        case "review.updated":
          return { type: "review.restore", id: event.itemId, set: event.set };
        case "task.created":
          return {
            type: "task.create",
            taskId: event.taskId,
            input: {
              title: event.title,
              ...(event.notes === undefined ? {} : { notes: event.notes }),
              ...(event.estimateMinutes === undefined ? {} : { estimateMinutes: event.estimateMinutes }),
              projectId: event.projectId,
              reason: input.reason,
            },
          };
        case "task.updated":
          return {
            type: "task.update",
            input: { taskId: event.taskId, ...event.set, reason: input.reason },
          };
        case "project.created":
          return {
            type: "project.create",
            projectId: event.projectId,
            input: {
              title: event.title,
              ...(event.color === undefined ? {} : { color: event.color }),
              reason: input.reason,
            },
          };
        case "project.updated":
          return {
            type: "project.update",
            input: { projectId: event.projectId, ...event.set, reason: input.reason },
          } as BatchCommand;
        case "page.created":
          return {
            type: "page.create",
            pageId: event.pageId,
            input: {
              projectId: event.projectId,
              kind: event.kind,
              title: event.title,
              body: event.body,
              pinned: event.pinned,
              reason: input.reason,
            },
          };
        case "page.updated":
          return {
            type: "page.update",
            input: { pageId: event.pageId, ...event.set, reason: input.reason },
          };
        case "chat.updated":
          return {
            type: "chat.update",
            input: { chatId: event.chatId, ...event.set },
          };
        case "day.updated": {
          const day = folded.days.get(event.dayId);
          if (!day || !event.set.suggestionOrder) throw new Error("Missing daily suggestion order");
          return {
            type: "day.suggestions",
            date: day.date,
            timezone: day.timezone,
            order: event.set.suggestionOrder,
          };
        }
        case "dayEntry.updated":
          return { type: "day.update", entryId: event.entryId, set: event.set };
        case "stackPreferences.updated":
          return { type: "preferences.update", set: event.set };
        case "stackTemplate.saved":
          return { type: "template.save", template: event.template };
        case "workInterval.updated":
          if (event.set.correctedSeconds === undefined)
            throw new Error("Only explicit time corrections can be reversed");
          return {
            type: "player.correct",
            intervalId: event.intervalId,
            seconds: event.set.correctedSeconds,
          };
        case "skill.saved":
          return {
            type: "skill.save",
            skillId: event.skillId,
            input: {
              name: event.name,
              description: event.description,
              body: event.body,
              reason: input.reason,
            },
          };
        case "skill.removed":
          return { type: "skill.remove", skillId: event.skillId, reason: input.reason };
        default:
          throw new Error(`Unsupported apply_changes event: ${event.type}`);
      }
    });
    const undoSource = events.find((event) => event.undoes)?.undoes;
    const committed = yield* ctx.mutations.executeBatch({
      commands,
      actor: ctx.actor,
      batchId: ctx.batchId,
      ...(undoSource ? { undoes: BatchIdSchema.make(undoSource) } : {}),
      now: ctx.nowIso,
    });
    return {
      batchId: committed.batchId,
      events: committed.events,
      summary: summarizeOps(input.ops, committed.events.length),
    } satisfies ApplyChangesSuccess;
  }

  const push = yield* EventStore.pushEvents(events, ctx.nowIso);
  if (!push.ok) {
    return fail(
      push.reject._tag === "clock_skew" ? `clock_skew: ${push.reject.id}` : push.reject.reason,
    );
  }

  return {
    batchId: ctx.batchId,
    events: attachAssignedSeqs(events, push.result),
    summary: summarizeOps(input.ops, push.result.accepted.length),
  } satisfies ApplyChangesSuccess;
});

/** Create or replace a page / brief. */
export type WritePageInput = {
  readonly pageId?: PageId;
  readonly projectId: ProjectId | null;
  readonly kind: Page["kind"];
  readonly title: string;
  readonly body: string;
  readonly pinned?: boolean;
  readonly reason: string;
};

export const writePage = Effect.fn("AgentTools.writePage")(function* (
  input: WritePageInput,
  ctx: ToolActorContext,
) {
  const folded = yield* EventStore.loadFolded;
  if (ctx.mutations) {
    const pageId = input.pageId ?? PageIdSchema.make(generateShortId("pg_"));
    const committed = yield* ctx.mutations.executeBatch({
      commands: [
        input.pageId
          ? {
              type: "page.update",
              input: {
                pageId,
                title: input.title,
                body: input.body,
                pinned: input.pinned,
                reason: input.reason,
              },
            }
          : {
              type: "page.create",
              pageId,
              input: {
                projectId: input.projectId,
                kind: input.kind,
                title: input.title,
                body: input.body,
                pinned: input.pinned,
                reason: input.reason,
              },
            },
      ],
      actor: ctx.actor,
      batchId: ctx.batchId,
      now: ctx.nowIso,
    });
    const page = committed.snapshot.pages.get(pageId);
    if (!page) return fail(`page not found after mutation: ${pageId}`);
    return { page, events: committed.events } satisfies WritePageSuccess;
  }
  const events: Event[] = [];
  let page: Page;

  if (input.pageId) {
    const current = folded.pages.get(input.pageId);
    if (!current) return fail(`page not found: ${input.pageId}`);
    const set: {
      title?: string;
      body?: string;
      pinned?: boolean;
    } = {};
    if (input.title !== current.title) set.title = input.title;
    if (input.body !== current.body) set.body = input.body;
    if (input.pinned !== undefined && input.pinned !== current.pinned) {
      set.pinned = input.pinned;
    }
    if (Object.keys(set).length === 0) {
      return { page: current, events: [] } satisfies WritePageSuccess;
    }
    const prev: Record<string, unknown> = {};
    for (const key of Object.keys(set)) {
      prev[key] = current[key as keyof Page];
    }
    const event: Event = {
      v: 1,
      type: "page.updated",
      id: generateEventId(),
      at: ctx.nowIso,
      by: ctx.actor,
      reason: input.reason,
      batch: ctx.batchId,
      pageId: input.pageId,
      set,
      prev: prev as never,
    };
    events.push(event);
    page = {
      ...current,
      title: set.title ?? current.title,
      body: set.body ?? current.body,
      pinned: set.pinned ?? current.pinned,
      updatedAt: ctx.nowIso,
      lastReason: input.reason,
    };
  } else {
    const pageId = PageIdSchema.make(generateShortId("pg_"));
    const event: Event = {
      v: 1,
      type: "page.created",
      id: generateEventId(),
      at: ctx.nowIso,
      by: ctx.actor,
      reason: input.reason,
      batch: ctx.batchId,
      pageId,
      projectId: input.projectId,
      kind: input.kind,
      title: input.title,
      body: input.body,
      pinned: input.pinned ?? false,
    };
    events.push(event);
    page = {
      id: pageId,
      projectId: input.projectId,
      kind: input.kind,
      title: input.title,
      body: input.body,
      pinned: input.pinned ?? false,
      createdAt: ctx.nowIso,
      updatedAt: ctx.nowIso,
      deletedAt: null,
      lastReason: input.reason,
    };
  }

  const push = yield* EventStore.pushEvents(events, ctx.nowIso);
  if (!push.ok) {
    return fail(
      push.reject._tag === "clock_skew" ? `clock_skew: ${push.reject.id}` : push.reject.reason,
    );
  }
  return { page, events: attachAssignedSeqs(events, push.result) } satisfies WritePageSuccess;
});

export type SaveSkillInput = {
  readonly name: string;
  readonly description: string;
  readonly body: string;
  readonly reason: string;
};

export type SaveSkillSuccess = {
  readonly skill: Skill;
  readonly events: readonly Event[];
};

function skillFieldError(
  field: string,
  schema: typeof SkillName | typeof SkillDescription | typeof SkillBody,
  value: string,
): string | null {
  if (Option.isSome(Schema.decodeUnknownOption(schema)(value))) return null;
  if (field === "name") {
    return "name must be lowercase letters, numbers, and hyphens, at most 64 characters, and cannot be create-skill";
  }
  if (field === "description") return "description must be 1–120 characters";
  return "body must be 1–1000 characters";
}

/** Create or replace a named skill after the person agrees to the exact text. */
export const saveSkill = Effect.fn("AgentTools.saveSkill")(function* (
  input: SaveSkillInput,
  ctx: ToolActorContext,
) {
  const nameError = skillFieldError("name", SkillName, input.name);
  if (nameError) return fail(nameError);
  const descriptionError = skillFieldError("description", SkillDescription, input.description);
  if (descriptionError) return fail(descriptionError);
  const bodyError = skillFieldError("body", SkillBody, input.body);
  if (bodyError) return fail(bodyError);
  const folded = yield* EventStore.loadFolded;
  const existing = findSkillByName(folded.skills, input.name);
  const skillId = existing?.id ?? SkillIdSchema.make(generateShortId("sk_"));
  if (ctx.mutations) {
    const committed = yield* ctx.mutations.executeBatch({
      commands: [
        {
          type: "skill.save",
          skillId,
          input: {
            name: input.name,
            description: input.description,
            body: input.body,
            reason: input.reason,
          },
        },
      ],
      actor: ctx.actor,
      batchId: ctx.batchId,
      now: ctx.nowIso,
    });
    const skill = committed.snapshot.skills?.get(skillId);
    if (!skill) return fail(`skill not found after mutation: ${skillId}`);
    return { skill, events: committed.events } satisfies SaveSkillSuccess;
  }
  return fail("save_skill requires the mutation writer");
});

export type RemoveSkillSuccess = {
  readonly skillId: ReturnType<typeof SkillIdSchema.make>;
  readonly events: readonly Event[];
};

/** Remove a saved skill by name. */
export const removeSkill = Effect.fn("AgentTools.removeSkill")(function* (
  input: { readonly name: string; readonly reason: string },
  ctx: ToolActorContext,
) {
  const nameError = skillFieldError("name", SkillName, input.name);
  if (nameError) return fail(nameError);
  const folded = yield* EventStore.loadFolded;
  const existing = findSkillByName(folded.skills, input.name);
  if (!existing) return fail(`skill not found: ${input.name}`);
  if (!ctx.mutations) return fail("remove_skill requires the mutation writer");
  const committed = yield* ctx.mutations.executeBatch({
    commands: [{ type: "skill.remove", skillId: existing.id, reason: input.reason }],
    actor: ctx.actor,
    batchId: ctx.batchId,
    now: ctx.nowIso,
  });
  return { skillId: existing.id, events: committed.events } satisfies RemoveSkillSuccess;
});

export type PresentDeliverableSuccess = {
  readonly deliverable: ChatDeliverable;
};

/** Validate a copy or file card and keep it on the in-flight turn until the reply is saved. */
export function presentDeliverable(
  input: unknown,
  presented: ChatDeliverable[],
): PresentDeliverableSuccess | ToolFailure {
  const parsed = Schema.decodeUnknownOption(PresentDeliverableTool.parametersSchema)(input);
  if (Option.isNone(parsed)) return fail("invalid present_deliverable arguments");
  const accepted = acceptDeliverable(parsed.value);
  if (Result.isFailure(accepted)) return fail(accepted.failure.message);
  if (presented.some((item) => item.id === accepted.success.id)) {
    return fail("deliverable already presented");
  }
  if (presented.length >= MAX_TURN_DELIVERABLES) {
    return fail(`at most ${MAX_TURN_DELIVERABLES} deliverables per turn`);
  }
  presented.push(accepted.success);
  return { deliverable: accepted.success };
}

/** Return the full stored body so a later turn can revise it. */
export const readDeliverable = Effect.fn("AgentTools.readDeliverable")(function* (id: string) {
  const folded = yield* EventStore.loadFolded;
  const deliverable = findDeliverable(folded.chats.values(), id);
  if (!deliverable) return fail(`deliverable not found: ${id}`);
  return { deliverable } satisfies PresentDeliverableSuccess;
});

export type OpenPrioritisationSuccess = {
  readonly messageId: string;
  readonly method: PrioritisationMethod;
  readonly taskCount: number;
  readonly closedPrevious: number;
};

/** Open an approved method as a system-message card. Does not change tasks. */
export const openPrioritisation = Effect.fn("AgentTools.openPrioritisation")(function* (
  input: {
    readonly method: PrioritisationMethod;
    readonly taskIds?: readonly string[];
    readonly perspective?: string;
  },
  ctx: ToolActorContext,
) {
  if (ctx.actor.kind !== "agent") return fail("open_prioritisation requires an agent turn");
  if (!ctx.mutations) return fail("open_prioritisation requires the mutation writer");
  const folded = yield* EventStore.loadFolded;
  const messageId = `prioritise_${generateEventId()}`;
  const planned = planOpenPrioritisation({
    method: input.method,
    chatId: ctx.actor.chatId,
    messageId,
    folded,
    approved: resolvedApprovedMethods(folded.stackPreferences.get("default")),
    ...(input.taskIds ? { taskIds: input.taskIds } : {}),
    ...(input.perspective ? { perspective: input.perspective } : {}),
  });
  if (!planned.ok) return fail(planned.message);
  yield* ctx.mutations.executeBatch({
    commands: planned.commands,
    actor: ctx.actor,
    batchId: ctx.batchId,
    now: ctx.nowIso,
  });
  return {
    messageId,
    method: input.method,
    taskCount: planned.taskCount,
    closedPrevious: planned.closedPrevious,
  } satisfies OpenPrioritisationSuccess;
});

export function isToolFailure(value: unknown): value is ToolFailure {
  return (
    typeof value === "object" &&
    value !== null &&
    "_tag" in value &&
    (value as { _tag: string })._tag === "ToolFailure"
  );
}

/** Fresh batch id for one agent write turn. */
export function newBatchId(): BatchId {
  return BatchIdSchema.make(`batch_${generateShortId("t_").slice(2)}`);
}
