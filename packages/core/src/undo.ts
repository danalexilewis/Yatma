// Copyright (c) T3 Tools / MIT — adapted for Yatma
import {
  applyContactChange,
  contactConflict,
  type Contact,
  type ContactChange,
} from "./contacts.ts";
import { compareEvents } from "./fold.ts";
import type { Event, PageUpdatedEvent, ProjectUpdatedEvent, TaskUpdatedEvent } from "./events.ts";
import type { ChatId, ContactId, PageId, ProjectId, SkillId, TaskId } from "./ids.ts";
import type { EventId } from "./ids.ts";
import type {
  Chat,
  ChatUpdatedFields,
  Page,
  PageUpdatedFields,
  Project,
  ProjectUpdatedFields,
  Skill,
  SkillFields,
  Task,
  TaskUpdatedFields,
} from "./schemas.ts";

import type {
  Day,
  DayEntry,
  DayEntryUpdatedFields,
  SuggestionOrder,
  WorkInterval,
  StackTemplate,
  StackPreferences,
  StackPreferencesUpdatedFields,
} from "./stackSchemas.ts";

import type { ReviewItem, ReviewUpdatedFields } from "./review.ts";

export type Entities = {
  readonly contacts?: ReadonlyMap<ContactId, Contact>;
  readonly reviewItems?: ReadonlyMap<string, ReviewItem>;
  readonly days?: ReadonlyMap<string, Day>;
  readonly dayEntries?: ReadonlyMap<string, DayEntry>;
  readonly workIntervals?: ReadonlyMap<string, WorkInterval>;
  readonly stackTemplates?: ReadonlyMap<string, StackTemplate>;
  readonly stackPreferences?: ReadonlyMap<string, StackPreferences>;
  readonly projects: ReadonlyMap<ProjectId, Project>;
  readonly tasks: ReadonlyMap<TaskId, Task>;
  readonly pages: ReadonlyMap<PageId, Page>;
  readonly chats: ReadonlyMap<ChatId, Chat>;
  readonly skills?: ReadonlyMap<SkillId, Skill>;
};

export type UndoSkip = {
  readonly entityId: string;
  readonly field: string;
  readonly reason: "changed_since" | "missing_entity" | "missing_preimage";
};

export type UndoRevert =
  | {
      readonly type: "contact.changed";
      readonly contactId: ContactId;
      readonly change: ContactChange;
    }
  | {
      readonly type: "day.updated";
      readonly dayId: string;
      readonly date: string;
      readonly timezone: string;
      readonly set: { readonly suggestionOrder: SuggestionOrder };
    }
  | { readonly type: "review.updated"; readonly itemId: string; readonly set: ReviewUpdatedFields }
  | { readonly type: "stackTemplate.saved"; readonly template: StackTemplate }
  | {
      readonly type: "workInterval.updated";
      readonly intervalId: string;
      readonly set: { readonly correctedSeconds: number | null };
    }
  | {
      readonly type: "dayEntry.updated";
      readonly entryId: string;
      readonly set: DayEntryUpdatedFields;
    }
  | { readonly type: "stackPreferences.updated"; readonly set: StackPreferencesUpdatedFields }
  | {
      readonly type: "task.updated";
      readonly taskId: TaskId;
      readonly set: TaskUpdatedFields;
    }
  | {
      readonly type: "project.updated";
      readonly projectId: ProjectId;
      readonly set: ProjectUpdatedFields;
    }
  | {
      readonly type: "page.updated";
      readonly pageId: PageId;
      readonly set: PageUpdatedFields;
    }
  | {
      readonly type: "chat.updated";
      readonly chatId: ChatId;
      readonly set: ChatUpdatedFields;
    }
  | {
      readonly type: "task.updated";
      readonly taskId: TaskId;
      readonly set: { readonly deleted: true };
      readonly fromCreate: true;
    }
  | {
      readonly type: "project.updated";
      readonly projectId: ProjectId;
      readonly set: { readonly archived: true };
      readonly fromCreate: true;
    }
  | {
      readonly type: "page.updated";
      readonly pageId: PageId;
      readonly set: { readonly deleted: true };
      readonly fromCreate: true;
    }
  | {
      readonly type: "skill.saved";
      readonly skillId: SkillId;
      readonly name: string;
      readonly description: string;
      readonly body: string;
    }
  | {
      readonly type: "skill.removed";
      readonly skillId: SkillId;
    };

export type UndoPlan = {
  readonly reverts: readonly UndoRevert[];
  readonly skipped: readonly UndoSkip[];
};

/** Latest event that wrote each entity field, keyed by `kind:id`. */
export type LatestWrites = ReadonlyMap<string, ReadonlyMap<string, EventId>>;

/** Build per-field latest-write provenance from the complete ordered event history. */
export function latestWritesFromEvents(events: readonly Event[]): LatestWrites {
  const latest = new Map<string, Map<string, EventId>>();
  const createdProjects = new Set<ProjectId>();
  const templateVersions = new Map<string, number>();
  const reviewRevisions = new Map<string, bigint>();
  function write(kind: string, id: string, fields: readonly string[], eventId: EventId): void {
    const key = `${kind}:${id}`;
    const fieldsByEntity = latest.get(key) ?? new Map<string, EventId>();
    for (const field of fields) fieldsByEntity.set(field, eventId);
    latest.set(key, fieldsByEntity);
  }
  const ordered = [...events].toSorted(compareEvents);
  for (const event of ordered) {
    switch (event.type) {
      case "contact.changed":
        write("contact", event.contactId, [contactField(event.change)], event.id);
        break;
      case "review.received": {
        const revision = reviewRevisions.get(event.item.id);
        if (revision !== undefined && BigInt(event.item.sourceRevision) <= revision) break;
        reviewRevisions.set(event.item.id, BigInt(event.item.sourceRevision));
        write(
          "review",
          event.item.id,
          revision === undefined
            ? Object.keys(event.item)
            : ["title", "sourceText", "sourceUrl", "sourceRevision", "seenAt"],
          event.id,
        );
        break;
      }
      case "review.updated":
        write("review", event.itemId, Object.keys(event.set), event.id);
        break;
      case "stackTemplate.saved": {
        const version = templateVersions.get(event.template.id);
        if (version !== undefined && event.template.version < version) break;
        templateVersions.set(event.template.id, event.template.version);
        write("stackTemplate", event.template.id, ["snapshot"], event.id);
        break;
      }
      case "workInterval.created":
        write("workInterval", event.interval.id, Object.keys(event.interval), event.id);
        break;
      case "workInterval.updated":
        write("workInterval", event.intervalId, Object.keys(event.set), event.id);
        break;
      case "day.updated":
        write("day", event.dayId, Object.keys(event.set), event.id);
        break;
      case "dayEntry.created":
        write("dayEntry", event.entry.id, Object.keys(event.entry), event.id);
        break;
      case "dayEntry.updated":
        write("dayEntry", event.entryId, Object.keys(event.set), event.id);
        break;
      case "stackPreferences.updated":
        write("stackPreferences", "default", Object.keys(event.set), event.id);
        break;
      case "task.created":
        write(
          "task",
          event.taskId,
          [
            "projectId",
            "title",
            "tags",
            "notes",
            "todos",
            "estimateMinutes",
            "actualMinutes",
            "replyFollowUp",
            "place",
            "mentalMode",
            "priority",
            "scheduledDate",
            "dueDate",
            "status",
            "quadrant",
            "position",
            "deleted",
            "imageUrl",
          ],
          event.id,
        );
        break;
      case "task.updated":
        write("task", event.taskId, Object.keys(event.set), event.id);
        break;
      case "project.created":
        if (createdProjects.has(event.projectId)) break;
        createdProjects.add(event.projectId);
        write(
          "project",
          event.projectId,
          [
            "title",
            "color",
            "description",
            "taskPrefix",
            "targetDate",
            "bookmarks",
            "emailRules",
            "imageUrl",
            "archived",
          ],
          event.id,
        );
        break;
      case "project.updated":
        write("project", event.projectId, Object.keys(event.set), event.id);
        break;
      case "page.created":
        write(
          "page",
          event.pageId,
          ["projectId", "kind", "title", "body", "pinned", "deleted"],
          event.id,
        );
        break;
      case "page.updated":
        write("page", event.pageId, Object.keys(event.set), event.id);
        break;
      case "skill.saved":
        write("skill", event.skillId, ["name", "description", "body"], event.id);
        break;
      case "skill.removed":
        write("skill", event.skillId, ["name", "description", "body"], event.id);
        break;
      case "chat.created":
        write("chat", event.chatId, ["projectId", "title", "summary", "headings"], event.id);
        break;
      case "chat.updated":
        write("chat", event.chatId, Object.keys(event.set), event.id);
        break;
    }
  }
  return latest;
}

function valuesEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((value, index) => valuesEqual(value, b[index]));
  }
  if (typeof a === "object" && a !== null && typeof b === "object" && b !== null) {
    const left = Object.entries(a);
    return (
      left.length === Object.keys(b).length &&
      left.every(
        ([key, value]) =>
          Object.hasOwn(b, key) && valuesEqual(value, (b as Record<string, unknown>)[key]),
      )
    );
  }
  if (a == null || b == null) return a === b;
  return false;
}

function readTaskField(task: Task, field: keyof TaskUpdatedFields): unknown {
  if (field === "deleted") return task.deletedAt !== null;
  if (
    field === "priority" ||
    field === "scheduledDate" ||
    field === "actualMinutes" ||
    field === "replyFollowUp"
  )
    return task[field] ?? null;
  if (field === "todos") return task.todos ?? [];
  if (field === "tags") return task.tags ?? [];
  if (
    field === "estimateMinutes" ||
    field === "place" ||
    field === "mentalMode" ||
    field === "imageUrl"
  )
    return task[field] ?? null;
  return task[field as keyof Task];
}

function readProjectField(project: Project, field: keyof ProjectUpdatedFields): unknown {
  if (field === "archived") return project.archivedAt !== null;
  if (field === "description") return project.description ?? "";
  if (field === "targetDate") return project.targetDate ?? null;
  if (field === "bookmarks" || field === "emailRules") return project[field] ?? [];
  if (field === "imageUrl") return project.imageUrl ?? null;
  return project[field as keyof Project];
}

function readPageField(page: Page, field: keyof PageUpdatedFields): unknown {
  if (field === "deleted") return page.deletedAt !== null;
  return page[field as keyof Page];
}

function readChatField(chat: Chat, field: keyof ChatUpdatedFields): unknown {
  if (field === "headings") return chat.headings ?? [];
  return chat[field as keyof Chat];
}

function planTaskUpdateUndo(
  event: TaskUpdatedEvent,
  current: Entities,
  skipped: UndoSkip[],
  latestWrites?: LatestWrites,
): UndoRevert | null {
  const task = current.tasks.get(event.taskId);
  if (!task) {
    for (const field of Object.keys(event.set)) {
      skipped.push({ entityId: event.taskId, field, reason: "missing_entity" });
    }
    return null;
  }
  if (event.prev === undefined) {
    for (const field of Object.keys(event.set)) {
      skipped.push({ entityId: event.taskId, field, reason: "missing_preimage" });
    }
    return null;
  }

  const set: Record<string, unknown> = {};
  for (const key of Object.keys(event.set) as Array<keyof TaskUpdatedFields>) {
    const latest = latestWrites?.get(`task:${event.taskId}`)?.get(key);
    if (latestWrites && latest !== event.id) {
      skipped.push({ entityId: event.taskId, field: key, reason: "changed_since" });
      continue;
    }
    const batchValue = event.set[key];
    if (batchValue === undefined) continue;
    const currentValue = readTaskField(task, key);
    if (!valuesEqual(currentValue, batchValue)) {
      skipped.push({ entityId: event.taskId, field: key, reason: "changed_since" });
      continue;
    }
    const prevValue = event.prev[key];
    if (prevValue === undefined) {
      skipped.push({ entityId: event.taskId, field: key, reason: "missing_preimage" });
      continue;
    }
    set[key] = prevValue;
  }
  // Scheduling and waiting clear one another. Never implicitly erase a later choice.
  if (set.replyFollowUp && task.scheduledDate && set.scheduledDate === undefined) {
    delete set.replyFollowUp;
    skipped.push({ entityId: event.taskId, field: "replyFollowUp", reason: "changed_since" });
  }
  if (set.scheduledDate && task.replyFollowUp && set.replyFollowUp === undefined) {
    delete set.scheduledDate;
    skipped.push({ entityId: event.taskId, field: "scheduledDate", reason: "changed_since" });
  }
  // Reopening clears the report, so a newer correction also protects the completion.
  if (
    set.status &&
    set.status !== "done" &&
    task.actualMinutes != null &&
    set.actualMinutes === undefined
  ) {
    delete set.status;
    skipped.push({ entityId: event.taskId, field: "status", reason: "changed_since" });
  }
  if (Object.keys(set).length === 0) return null;
  return { type: "task.updated", taskId: event.taskId, set: set as TaskUpdatedFields };
}

function planProjectUpdateUndo(
  event: ProjectUpdatedEvent,
  current: Entities,
  skipped: UndoSkip[],
  latestWrites?: LatestWrites,
): UndoRevert | null {
  const project = current.projects.get(event.projectId);
  if (!project) {
    for (const field of Object.keys(event.set)) {
      skipped.push({ entityId: event.projectId, field, reason: "missing_entity" });
    }
    return null;
  }
  if (event.prev === undefined) {
    for (const field of Object.keys(event.set)) {
      skipped.push({ entityId: event.projectId, field, reason: "missing_preimage" });
    }
    return null;
  }

  const set: Record<string, unknown> = {};
  for (const key of Object.keys(event.set) as Array<keyof ProjectUpdatedFields>) {
    const latest = latestWrites?.get(`project:${event.projectId}`)?.get(key);
    if (latestWrites && latest !== event.id) {
      skipped.push({ entityId: event.projectId, field: key, reason: "changed_since" });
      continue;
    }
    const batchValue = event.set[key];
    if (batchValue === undefined) continue;
    const currentValue = readProjectField(project, key);
    if (!valuesEqual(currentValue, batchValue)) {
      skipped.push({ entityId: event.projectId, field: key, reason: "changed_since" });
      continue;
    }
    const prevValue = event.prev[key];
    if (prevValue === undefined) {
      skipped.push({ entityId: event.projectId, field: key, reason: "missing_preimage" });
      continue;
    }
    set[key] = prevValue;
  }
  if (Object.keys(set).length === 0) return null;
  return { type: "project.updated", projectId: event.projectId, set: set as ProjectUpdatedFields };
}

function planPageUpdateUndo(
  event: PageUpdatedEvent,
  current: Entities,
  skipped: UndoSkip[],
  latestWrites?: LatestWrites,
): UndoRevert | null {
  const page = current.pages.get(event.pageId);
  if (!page) {
    for (const field of Object.keys(event.set)) {
      skipped.push({ entityId: event.pageId, field, reason: "missing_entity" });
    }
    return null;
  }
  if (event.prev === undefined) {
    for (const field of Object.keys(event.set)) {
      skipped.push({ entityId: event.pageId, field, reason: "missing_preimage" });
    }
    return null;
  }

  const set: Record<string, unknown> = {};
  for (const key of Object.keys(event.set) as Array<keyof PageUpdatedFields>) {
    const latest = latestWrites?.get(`page:${event.pageId}`)?.get(key);
    if (latestWrites && latest !== event.id) {
      skipped.push({ entityId: event.pageId, field: key, reason: "changed_since" });
      continue;
    }
    const batchValue = event.set[key];
    if (batchValue === undefined) continue;
    const currentValue = readPageField(page, key);
    if (!valuesEqual(currentValue, batchValue)) {
      skipped.push({ entityId: event.pageId, field: key, reason: "changed_since" });
      continue;
    }
    const prevValue = event.prev[key];
    if (prevValue === undefined) {
      skipped.push({ entityId: event.pageId, field: key, reason: "missing_preimage" });
      continue;
    }
    set[key] = prevValue;
  }
  if (Object.keys(set).length === 0) return null;
  return { type: "page.updated", pageId: event.pageId, set: set as PageUpdatedFields };
}

/**
 * Revert a batch: only fields that still hold the batch's written values are
 * restored (using each update event's `prev`). Creates become soft-deletes
 * when the entity is still present.
 */
export function planUndo(
  batchEvents: readonly Event[],
  currentEntities: Entities,
  latestWrites?: LatestWrites,
): UndoPlan {
  const reverts: UndoRevert[] = [];
  const skipped: UndoSkip[] = [];

  // Latest write per entity field wins; process in forward order and keep last revert.
  const taskReverts = new Map<TaskId, UndoRevert>();
  const projectReverts = new Map<ProjectId, UndoRevert>();
  const pageReverts = new Map<PageId, UndoRevert>();
  const chatReverts = new Map<ChatId, UndoRevert>();
  const createdTasks = new Set<TaskId>();
  const createdProjects = new Set<ProjectId>();
  const createdPages = new Set<PageId>();

  const earliestPrev = new Map<string, Record<string, unknown>>();
  const finalSets = new Map<string, Record<string, unknown>>();
  const finalEvents = new Map<string, Event>();
  const finalFieldIds = new Map<string, Map<string, EventId>>();
  for (const event of batchEvents) {
    if (
      event.type !== "task.updated" &&
      event.type !== "project.updated" &&
      event.type !== "page.updated" &&
      event.type !== "chat.updated"
    )
      continue;
    const kind = event.type.split(".")[0]!;
    const id =
      event.type === "task.updated"
        ? event.taskId
        : event.type === "project.updated"
          ? event.projectId
          : event.type === "page.updated"
            ? event.pageId
            : event.chatId;
    const key = `${kind}:${id}`;
    const prev = earliestPrev.get(key) ?? {};
    const set = finalSets.get(key) ?? {};
    const fieldIds = finalFieldIds.get(key) ?? new Map<string, EventId>();
    for (const field of Object.keys(event.set)) {
      if (!(field in prev) && event.prev && field in event.prev)
        prev[field] = event.prev[field as keyof typeof event.prev];
      set[field] = event.set[field as keyof typeof event.set];
      fieldIds.set(field, event.id);
    }
    earliestPrev.set(key, prev);
    finalSets.set(key, set);
    finalEvents.set(key, event);
    finalFieldIds.set(key, fieldIds);
  }
  const aggregated = new Map<string, Event>();
  for (const [key, event] of finalEvents) {
    const set = finalSets.get(key)!;
    const prev = earliestPrev.get(key)!;
    const [kind, id] = key.split(":", 2);
    const latestForEntity = latestWrites?.get(`${kind}:${id}`);
    if (latestWrites) {
      for (const field of Object.keys(set)) {
        const finalId = finalFieldIds.get(key)?.get(field);
        if (latestForEntity?.get(field) !== finalId) {
          skipped.push({ entityId: id!, field, reason: "changed_since" });
          delete set[field];
          delete prev[field];
        }
      }
    }
    if (event.type === "task.updated")
      aggregated.set(key, { ...event, set, prev } as TaskUpdatedEvent);
    else if (event.type === "project.updated")
      aggregated.set(key, { ...event, set, prev } as ProjectUpdatedEvent);
    else if (event.type === "page.updated")
      aggregated.set(key, { ...event, set, prev } as PageUpdatedEvent);
    else aggregated.set(key, { ...event, set, prev } as Event);
  }
  const batchEventIds = new Set(batchEvents.map((event) => event.id));
  function skipCreatedUndoIfChanged(kind: string, entityId: string): boolean {
    const latest = latestWrites?.get(`${kind}:${entityId}`);
    if (!latestWrites || !latest) return false;
    let changed = false;
    for (const [field, eventId] of latest) {
      if (!batchEventIds.has(eventId)) {
        skipped.push({ entityId, field, reason: "changed_since" });
        changed = true;
      }
    }
    return changed;
  }

  for (const event of batchEvents) {
    switch (event.type) {
      case "task.created": {
        createdTasks.add(event.taskId);
        if (skipCreatedUndoIfChanged("task", event.taskId)) break;
        const task = currentEntities.tasks.get(event.taskId);
        if (!task || task.deletedAt !== null) {
          skipped.push({
            entityId: event.taskId,
            field: "deleted",
            reason: task ? "changed_since" : "missing_entity",
          });
          break;
        }
        taskReverts.set(event.taskId, {
          type: "task.updated",
          taskId: event.taskId,
          set: { deleted: true },
          fromCreate: true,
        });
        break;
      }
      case "task.updated": {
        const aggregatedTask = aggregated.get(`task:${event.taskId}`) as TaskUpdatedEvent;
        if (!createdTasks.has(event.taskId) && aggregatedTask.id === event.id) {
          const revert = planTaskUpdateUndo(aggregatedTask, currentEntities, skipped);
          if (revert) taskReverts.set(event.taskId, revert);
        }
        break;
      }
      case "project.created": {
        createdProjects.add(event.projectId);
        if (skipCreatedUndoIfChanged("project", event.projectId)) break;
        const project = currentEntities.projects.get(event.projectId);
        if (!project) {
          skipped.push({
            entityId: event.projectId,
            field: "archived",
            reason: "missing_entity",
          });
          break;
        }
        projectReverts.set(event.projectId, {
          type: "project.updated",
          projectId: event.projectId,
          set: { archived: true },
          fromCreate: true,
        });
        break;
      }
      case "project.updated": {
        const aggregatedProject = aggregated.get(
          `project:${event.projectId}`,
        ) as ProjectUpdatedEvent;
        if (!createdProjects.has(event.projectId) && aggregatedProject.id === event.id) {
          const revert = planProjectUpdateUndo(aggregatedProject, currentEntities, skipped);
          if (revert) projectReverts.set(event.projectId, revert);
        }
        break;
      }
      case "page.created": {
        createdPages.add(event.pageId);
        if (skipCreatedUndoIfChanged("page", event.pageId)) break;
        const page = currentEntities.pages.get(event.pageId);
        if (!page || page.deletedAt !== null) {
          skipped.push({
            entityId: event.pageId,
            field: "deleted",
            reason: page ? "changed_since" : "missing_entity",
          });
          break;
        }
        pageReverts.set(event.pageId, {
          type: "page.updated",
          pageId: event.pageId,
          set: { deleted: true },
          fromCreate: true,
        });
        break;
      }
      case "page.updated": {
        const aggregatedPage = aggregated.get(`page:${event.pageId}`) as PageUpdatedEvent;
        if (!createdPages.has(event.pageId) && aggregatedPage.id === event.id) {
          const revert = planPageUpdateUndo(aggregatedPage, currentEntities, skipped);
          if (revert) pageReverts.set(event.pageId, revert);
        }
        break;
      }
      case "chat.updated": {
        const aggregatedChat = aggregated.get(`chat:${event.chatId}`) as Event;
        if (event.id !== aggregatedChat.id) break;
        const mergedEvent = aggregatedChat as typeof event;
        const chat = currentEntities.chats.get(mergedEvent.chatId);
        if (!chat) {
          for (const field of Object.keys(mergedEvent.set)) {
            skipped.push({ entityId: mergedEvent.chatId, field, reason: "missing_entity" });
          }
          break;
        }
        if (mergedEvent.prev === undefined) {
          for (const field of Object.keys(mergedEvent.set)) {
            skipped.push({ entityId: mergedEvent.chatId, field, reason: "missing_preimage" });
          }
          break;
        }
        const set: Record<string, unknown> = {};
        for (const key of Object.keys(mergedEvent.set) as Array<keyof ChatUpdatedFields>) {
          const latest = latestWrites?.get(`chat:${mergedEvent.chatId}`)?.get(key);
          if (latestWrites && latest !== mergedEvent.id) {
            skipped.push({ entityId: mergedEvent.chatId, field: key, reason: "changed_since" });
            continue;
          }
          const batchValue = mergedEvent.set[key];
          if (batchValue === undefined) continue;
          const currentValue = readChatField(chat, key);
          if (!valuesEqual(currentValue, batchValue)) {
            skipped.push({ entityId: event.chatId, field: key, reason: "changed_since" });
            continue;
          }
          const prevValue = mergedEvent.prev[key];
          if (prevValue === undefined) {
            skipped.push({ entityId: event.chatId, field: key, reason: "missing_preimage" });
            continue;
          }
          set[key] = prevValue;
        }
        if (Object.keys(set).length > 0) {
          chatReverts.set(mergedEvent.chatId, {
            type: "chat.updated",
            chatId: mergedEvent.chatId,
            set: set as ChatUpdatedFields,
          });
        }
        break;
      }
      default:
        break;
    }
  }

  const remainingContacts = new Map(currentEntities.contacts);
  const contactReverts = planContactUndo(
    batchEvents,
    currentEntities,
    remainingContacts,
    latestWrites,
    skipped,
  );
  // Archiving a newly-created project would hide a later manual reminder or task from Home.
  for (const id of createdProjects) {
    if (!projectReverts.has(id)) continue;
    const linked = [...remainingContacts.values()].some((contact) =>
      contact.projectIds.includes(id),
    );
    const used = [...currentEntities.tasks.values()].some((task) => {
      if (task.deletedAt || task.projectId !== id) return false;
      const revert = taskReverts.get(task.id);
      if (revert?.type !== "task.updated") return true;
      return !revert.set.deleted && !("projectId" in revert.set);
    });
    if (linked || used) {
      projectReverts.delete(id);
      skipped.push({ entityId: id, field: "archived", reason: "changed_since" });
    }
  }
  reverts.push(
    ...contactReverts,
    ...taskReverts.values(),
    ...projectReverts.values(),
    ...pageReverts.values(),
    ...chatReverts.values(),
  );
  reverts.push(...planDailyUndo(batchEvents, currentEntities, latestWrites, skipped));
  reverts.push(...planReviewUndo(batchEvents, currentEntities, latestWrites, skipped));
  reverts.push(...planSkillUndo(batchEvents, currentEntities, latestWrites, skipped));
  return { reverts, skipped };
}

/** Restore or remove a skill so the batch's first preimage is the live record again. */
function contactField(change: ContactChange) {
  if ("entry" in change) return "entry:" + change.entry.id;
  if ("entryId" in change) return "entry:" + change.entryId;
  if (change.kind === "project") return "project:" + change.projectId;
  return "profile";
}

/** Unwind entries before links and links before people. Preserve later edits, even equal writes. */
function planContactUndo(
  events: readonly Event[],
  current: Entities,
  contacts: Map<ContactId, Contact>,
  latest: LatestWrites | undefined,
  skipped: UndoSkip[],
): UndoRevert[] {
  const changes = events.filter((event) => event.type === "contact.changed");
  if (!changes.length) return [];
  const ids = new Set(changes.map((event) => event.id));
  const reverts: UndoRevert[] = [];
  for (const event of changes.reverse()) {
    const { contactId, change } = event;
    const field = contactField(change);
    const writes = latest?.get("contact:" + contactId);
    const intervening =
      change.kind === "create"
        ? writes && [...writes.values()].some((id) => !ids.has(id))
        : writes?.has(field) && !ids.has(writes.get(field)!);
    const contact = contacts.get(contactId);
    if (!contact || intervening) {
      skipped.push({
        entityId: contactId,
        field,
        reason: contact ? "changed_since" : "missing_entity",
      });
      continue;
    }
    let inverse: ContactChange | undefined;
    switch (change.kind) {
      case "create":
        if (
          !contact.emails.length &&
          !contact.projectIds.length &&
          !contact.entries.length &&
          contact.name === change.name
        )
          inverse = { kind: "remove" };
        break;
      case "project":
        if (change.linked) inverse = { ...change, linked: false };
        break;
      case "addEntry":
        inverse = { kind: "removeEntry", entryId: change.entry.id };
        break;
      case "editEntry":
        if (event.previousEntry) inverse = { kind: "editEntry", entry: event.previousEntry };
        break;
      case "fulfill":
        if (change.fulfilled) inverse = { ...change, fulfilled: false };
        break;
    }
    if (
      !inverse ||
      contactConflict(contacts, current.projects, {
        type: "contact.change",
        contactId,
        change: inverse,
      }) ||
      !applyContactChange(contacts, { contactId, change: inverse, at: event.at })
    ) {
      skipped.push({
        entityId: contactId,
        field,
        reason: inverse ? "changed_since" : "missing_preimage",
      });
      continue;
    }
    reverts.push({ type: "contact.changed", contactId, change: inverse });
  }
  return reverts;
}

function planSkillUndo(
  events: readonly Event[],
  current: Entities,
  latestWrites: LatestWrites | undefined,
  skipped: UndoSkip[],
): UndoRevert[] {
  const aggregates = new Map<
    SkillId,
    {
      firstPrev: SkillFields | null | undefined;
      lastId: Event["id"];
    }
  >();
  for (const event of events) {
    if (event.type !== "skill.saved" && event.type !== "skill.removed") continue;
    const existing = aggregates.get(event.skillId);
    aggregates.set(event.skillId, {
      firstPrev: existing === undefined ? event.prev : existing.firstPrev,
      lastId: event.id,
    });
  }
  const result: UndoRevert[] = [];
  for (const [skillId, aggregate] of aggregates) {
    if (aggregate.firstPrev === undefined) {
      skipped.push({ entityId: skillId, field: "snapshot", reason: "missing_preimage" });
      continue;
    }
    const latest = latestWrites?.get(`skill:${skillId}`);
    if (latestWrites && latest) {
      const changed = [...latest.values()].some((eventId) => eventId !== aggregate.lastId);
      if (changed) {
        skipped.push({ entityId: skillId, field: "snapshot", reason: "changed_since" });
        continue;
      }
    }
    const skill = current.skills?.get(skillId);
    if (aggregate.firstPrev === null) {
      if (skill) result.push({ type: "skill.removed", skillId });
      continue;
    }
    const nameReused = [...(current.skills?.values() ?? [])].some(
      (other) => other.id !== skillId && other.name === aggregate.firstPrev?.name,
    );
    if (nameReused) {
      skipped.push({ entityId: skillId, field: "name", reason: "changed_since" });
      continue;
    }
    result.push({
      type: "skill.saved",
      skillId,
      ...aggregate.firstPrev,
    });
  }
  return result;
}

function planDailyUndo(
  events: readonly Event[],
  current: Entities,
  latestWrites: LatestWrites | undefined,
  skipped: UndoSkip[],
): UndoRevert[] {
  const result: UndoRevert[] = [];
  const created = new Set<string>();
  const updates = new Map<
    string,
    {
      kind: "day" | "entry" | "preferences";
      id: string;
      prev: Record<string, unknown>;
      set: Record<string, unknown>;
      ids: Map<string, EventId>;
    }
  >();
  const eventIds = new Set(events.map((event) => event.id));
  for (const event of events) {
    // An entry assembled from a task's schedule can predate the first visit to Today.
    // Reverting the schedule handles membership. Undo its position and allocation normally.
    if (event.type === "dayEntry.created" && event.entry.origin !== "schedule")
      created.add(event.entry.id);
    if (
      event.type !== "dayEntry.updated" &&
      event.type !== "stackPreferences.updated" &&
      event.type !== "day.updated"
    )
      continue;
    const kind =
      event.type === "day.updated"
        ? "day"
        : event.type === "dayEntry.updated"
          ? "entry"
          : "preferences";
    const id =
      event.type === "day.updated"
        ? event.dayId
        : event.type === "dayEntry.updated"
          ? event.entryId
          : "default";
    const key = `${kind}:${id}`;
    const aggregate: {
      kind: "day" | "entry" | "preferences";
      id: string;
      prev: Record<string, unknown>;
      set: Record<string, unknown>;
      ids: Map<string, EventId>;
    } = updates.get(key) ?? { kind, id, prev: {}, set: {}, ids: new Map() };
    for (const [field, value] of Object.entries(event.set)) {
      if (kind === "day" && field !== "suggestionOrder") continue;
      if (!(field in aggregate.prev) && event.prev && field in event.prev)
        aggregate.prev[field] = Reflect.get(event.prev, field);
      aggregate.set[field] = value;
      aggregate.ids.set(field, event.id);
    }
    updates.set(key, aggregate);
  }
  for (const id of created) {
    const entry = current.dayEntries?.get(id);
    if (!entry) {
      skipped.push({ entityId: id, field: "status", reason: "missing_entity" });
      continue;
    }
    const writes = latestWrites?.get(`dayEntry:${id}`);
    if (writes && [...writes.values()].some((eventId) => !eventIds.has(eventId))) {
      skipped.push({ entityId: id, field: "status", reason: "changed_since" });
      continue;
    }
    if (entry.status !== "removed")
      result.push({ type: "dayEntry.updated", entryId: id, set: { status: "removed" } });
  }
  for (const aggregate of updates.values()) {
    if (aggregate.kind === "entry" && created.has(aggregate.id)) continue;
    const day = aggregate.kind === "day" ? current.days?.get(aggregate.id) : undefined;
    const entity =
      aggregate.kind === "day"
        ? day
        : aggregate.kind === "entry"
          ? current.dayEntries?.get(aggregate.id)
          : current.stackPreferences?.get("default");
    const key =
      aggregate.kind === "day"
        ? `day:${aggregate.id}`
        : aggregate.kind === "entry"
          ? `dayEntry:${aggregate.id}`
          : "stackPreferences:default";
    const set: Record<string, unknown> = {};
    for (const [field, value] of Object.entries(aggregate.set)) {
      if (!entity) {
        skipped.push({ entityId: aggregate.id, field, reason: "missing_entity" });
        continue;
      }
      if (
        (field === "status" &&
          value === "done" &&
          "taskId" in entity &&
          skipped.some((skip) => skip.entityId === entity.taskId && skip.field === "status")) ||
        (latestWrites && latestWrites.get(key)?.get(field) !== aggregate.ids.get(field)) ||
        !valuesEqual(Reflect.get(entity, field), value)
      ) {
        skipped.push({ entityId: aggregate.id, field, reason: "changed_since" });
        continue;
      }
      if (!(field in aggregate.prev)) {
        skipped.push({ entityId: aggregate.id, field, reason: "missing_preimage" });
        continue;
      }
      set[field] = aggregate.prev[field];
    }
    if (!Object.keys(set).length) continue;
    if (day)
      result.push({
        type: "day.updated",
        dayId: day.id,
        date: day.date,
        timezone: day.timezone,
        set: { suggestionOrder: set.suggestionOrder as SuggestionOrder },
      });
    else if (aggregate.kind === "entry")
      result.push({
        type: "dayEntry.updated",
        entryId: aggregate.id,
        set: set as DayEntryUpdatedFields,
      });
    else
      result.push({ type: "stackPreferences.updated", set: set as StackPreferencesUpdatedFields });
  }
  result.push(...planTemplateAndCorrectionUndo(events, current, latestWrites, skipped));
  // Interval closures remain historical evidence. Undo never creates an open interval.
  return result;
}

/** Restore saved routine snapshots and reviewed duration fields while retaining event history. */
function planTemplateAndCorrectionUndo(
  events: readonly Event[],
  current: Entities,
  latestWrites: LatestWrites | undefined,
  skipped: UndoSkip[],
): UndoRevert[] {
  const result: UndoRevert[] = [];
  const templates = new Map<
    string,
    {
      first: Extract<Event, { type: "stackTemplate.saved" }>;
      final: Extract<Event, { type: "stackTemplate.saved" }>;
    }
  >();
  const corrections = new Map<
    string,
    { previous: number | null | undefined; final: number | null; eventId: EventId }
  >();
  for (const event of events) {
    if (event.type === "stackTemplate.saved") {
      const aggregate = templates.get(event.template.id);
      templates.set(event.template.id, { first: aggregate?.first ?? event, final: event });
    }
    if (event.type === "workInterval.updated" && event.set.correctedSeconds !== undefined) {
      const aggregate = corrections.get(event.intervalId);
      corrections.set(event.intervalId, {
        previous: aggregate ? aggregate.previous : event.prev?.correctedSeconds,
        final: event.set.correctedSeconds,
        eventId: event.id,
      });
    }
  }
  function templateValues(template: StackTemplate): Omit<StackTemplate, "updatedAt"> {
    const { updatedAt: _updatedAt, ...fields } = template;
    return { ...fields, archived: template.archived ?? false };
  }
  for (const [id, aggregate] of templates) {
    const template = current.stackTemplates?.get(id);
    if (!template) {
      skipped.push({ entityId: id, field: "snapshot", reason: "missing_entity" });
      continue;
    }
    if (
      (latestWrites &&
        latestWrites.get(`stackTemplate:${id}`)?.get("snapshot") !== aggregate.final.id) ||
      !valuesEqual(templateValues(template), templateValues(aggregate.final.template))
    ) {
      skipped.push({ entityId: id, field: "snapshot", reason: "changed_since" });
      continue;
    }
    if (aggregate.first.prev === undefined) {
      skipped.push({ entityId: id, field: "snapshot", reason: "missing_preimage" });
      continue;
    }
    const previous = aggregate.first.prev;
    result.push({
      type: "stackTemplate.saved",
      template:
        previous === null
          ? { ...template, archived: true, version: template.version + 1 }
          : {
              ...previous,
              archived: previous.archived ?? false,
              version: template.version + 1,
              updatedAt: template.updatedAt,
            },
    });
  }
  for (const [id, aggregate] of corrections) {
    const interval = current.workIntervals?.get(id);
    if (!interval) {
      skipped.push({ entityId: id, field: "correctedSeconds", reason: "missing_entity" });
      continue;
    }
    if (
      (latestWrites &&
        latestWrites.get(`workInterval:${id}`)?.get("correctedSeconds") !== aggregate.eventId) ||
      interval.correctedSeconds !== aggregate.final ||
      interval.endedAt === null
    ) {
      skipped.push({ entityId: id, field: "correctedSeconds", reason: "changed_since" });
      continue;
    }
    if (aggregate.previous === undefined) {
      skipped.push({ entityId: id, field: "correctedSeconds", reason: "missing_preimage" });
      continue;
    }
    result.push({
      type: "workInterval.updated",
      intervalId: id,
      set: { correctedSeconds: aggregate.previous },
    });
  }
  return result;
}

/** Review decisions use earliest preimages and final field provenance, preserving later edits. */
function planReviewUndo(
  events: readonly Event[],
  current: Entities,
  latestWrites: LatestWrites | undefined,
  skipped: UndoSkip[],
): UndoRevert[] {
  const updates = new Map<
    string,
    { prev: Record<string, unknown>; set: Record<string, unknown>; ids: Map<string, EventId> }
  >();
  for (const event of events) {
    if (event.type !== "review.updated") continue;
    const aggregate = updates.get(event.itemId) ?? {
      prev: {},
      set: {},
      ids: new Map<string, EventId>(),
    };
    for (const [field, value] of Object.entries(event.set)) {
      if (!(field in aggregate.set) && event.prev && Object.hasOwn(event.prev, field))
        aggregate.prev[field] = Reflect.get(event.prev, field);
      aggregate.set[field] = value;
      aggregate.ids.set(field, event.id);
    }
    updates.set(event.itemId, aggregate);
  }
  const output: UndoRevert[] = [];
  for (const [id, aggregate] of updates) {
    const item = current.reviewItems?.get(id);
    const set: Record<string, unknown> = {};
    for (const [field, value] of Object.entries(aggregate.set)) {
      if (!item) {
        skipped.push({ entityId: id, field, reason: "missing_entity" });
        continue;
      }
      if (
        (latestWrites &&
          latestWrites.get(`review:${id}`)?.get(field) !== aggregate.ids.get(field)) ||
        !valuesEqual(Reflect.get(item, field), value)
      ) {
        skipped.push({ entityId: id, field, reason: "changed_since" });
        continue;
      }
      if (!(field in aggregate.prev)) {
        skipped.push({ entityId: id, field, reason: "missing_preimage" });
        continue;
      }
      set[field] = aggregate.prev[field];
    }
    if (Object.keys(set).length)
      output.push({ type: "review.updated", itemId: id, set: set as ReviewUpdatedFields });
  }
  return output;
}
