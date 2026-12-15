// Copyright (c) T3 Tools / MIT — adapted for Yatma
import { availablePrefix, taskNumberAllocator, UNASSIGNED_PREFIX } from "./taskCodes.ts";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

import type {
  ChatCreatedEvent,
  ChatMessageEvent,
  ChatUpdatedEvent,
  Event,
  PageCreatedEvent,
  PageUpdatedEvent,
  ProjectCreatedEvent,
  ProjectUpdatedEvent,
  SkillRemovedEvent,
  SkillSavedEvent,
  TaskCreatedEvent,
  TaskUpdatedEvent,
} from "./events.ts";
import { Event as EventSchema } from "./events.ts";
import { applyContactChange, type Contact } from "./contacts.ts";
import type { ContactId, ChatId, PageId, ProjectId, SkillId, TaskId } from "./ids.ts";
import type { Chat, Page, Project, Skill, Task } from "./schemas.ts";

import { applyStackEvent, copyStackMaps, reconcileTerminalIntervals } from "./stackFold.ts";
import type {
  Day,
  DayEntry,
  WorkInterval,
  StackTemplate,
  StackPreferences,
} from "./stackSchemas.ts";

import type { ReviewItem } from "./review.ts";
import { applyReviewEvent } from "./reviewPolicy.ts";

const decodeEvent = Schema.decodeUnknownOption(EventSchema);

export type ParsedEventLine =
  | { readonly ok: true; readonly event: Event }
  | { readonly ok: false; readonly reason: "empty" | "invalid" };

export function parseEventLine(line: string): ParsedEventLine {
  const trimmed = line.trim();
  if (trimmed.length === 0) return { ok: false, reason: "empty" };
  let raw: unknown;
  try {
    raw = JSON.parse(trimmed);
  } catch {
    return { ok: false, reason: "invalid" };
  }
  const decoded = decodeEvent(raw);
  if (Option.isNone(decoded)) return { ok: false, reason: "invalid" };
  return { ok: true, event: decoded.value };
}

export function compareEvents(a: Event, b: Event): number {
  const aMs = Date.parse(a.at);
  const bMs = Date.parse(b.at);
  if (Number.isFinite(aMs) && Number.isFinite(bMs) && aMs !== bMs) return aMs - bMs;
  if ((!Number.isFinite(aMs) || !Number.isFinite(bMs)) && a.at !== b.at)
    return a.at < b.at ? -1 : 1;
  if (a.id < b.id) return -1;
  if (a.id > b.id) return 1;
  return 0;
}

/** Sort by (at, id) and drop duplicate ids (last occurrence wins before sort). */
export function dedupeAndSortEvents(events: readonly Event[]): Event[] {
  const byId = new Map<string, Event>();
  for (const event of events) {
    byId.set(event.id, event);
  }
  return [...byId.values()].toSorted(compareEvents);
}

function applyTaskCreated(tasks: Map<TaskId, Task>, event: TaskCreatedEvent): void {
  tasks.set(event.taskId, {
    id: event.taskId,
    projectId: event.projectId,
    title: event.title,
    tags: event.tags ?? [],
    notes: event.notes ?? "",
    todos: event.todos ?? [],
    estimateMinutes: event.estimateMinutes ?? null,
    place: event.place ?? null,
    mentalMode: event.mentalMode ?? null,
    priority: event.priority ?? null,
    scheduledDate: event.scheduledDate ?? null,
    dueDate: event.dueDate ?? null,
    status: event.status,
    quadrant: event.quadrant,
    position: event.position,
    imageUrl: event.imageUrl ?? null,
    createdAt: event.at,
    createdBy: event.by,
    updatedAt: event.at,
    completedAt: event.status === "done" ? event.at : null,
    deletedAt: null,
    lastReason: event.reason ?? null,
  });
}

function applyTaskUpdated(tasks: Map<TaskId, Task>, event: TaskUpdatedEvent): void {
  const existing = tasks.get(event.taskId);
  if (!existing) return;
  const set = event.set;
  const nextStatus = set.status ?? existing.status;
  const deleted = set.deleted;
  tasks.set(event.taskId, {
    ...existing,
    ...(set.actualMinutes !== undefined ? { actualMinutes: set.actualMinutes } : {}),
    ...(set.replyFollowUp !== undefined ? { replyFollowUp: set.replyFollowUp } : {}),
    projectId: set.projectId !== undefined ? set.projectId : existing.projectId,
    title: set.title ?? existing.title,
    tags: set.tags ?? existing.tags ?? [],
    notes: set.notes ?? existing.notes,
    todos: set.todos ?? existing.todos ?? [],
    estimateMinutes:
      set.estimateMinutes !== undefined ? set.estimateMinutes : (existing.estimateMinutes ?? null),
    place: set.place !== undefined ? set.place : (existing.place ?? null),
    mentalMode: set.mentalMode !== undefined ? set.mentalMode : (existing.mentalMode ?? null),
    priority: set.priority !== undefined ? set.priority : (existing.priority ?? null),
    scheduledDate:
      set.scheduledDate !== undefined ? set.scheduledDate : (existing.scheduledDate ?? null),
    dueDate: set.dueDate !== undefined ? set.dueDate : existing.dueDate,
    status: nextStatus,
    quadrant: set.quadrant !== undefined ? set.quadrant : existing.quadrant,
    position: set.position ?? existing.position,
    imageUrl: set.imageUrl !== undefined ? set.imageUrl : (existing.imageUrl ?? null),
    updatedAt: event.at,
    completedAt:
      nextStatus === "done"
        ? (existing.completedAt ?? event.at)
        : nextStatus !== existing.status
          ? null
          : existing.completedAt,
    deletedAt:
      deleted === true
        ? (existing.deletedAt ?? event.at)
        : deleted === false
          ? null
          : existing.deletedAt,
    lastReason: event.reason ?? existing.lastReason,
  });
}

function applyProjectCreated(projects: Map<ProjectId, Project>, event: ProjectCreatedEvent): void {
  if (projects.has(event.projectId)) return;
  projects.set(event.projectId, {
    id: event.projectId,
    taskPrefix: availablePrefix(event.title, projects.values()),
    title: event.title,
    color: event.color ?? null,
    imageUrl: event.imageUrl ?? null,
    description: "",
    targetDate: null,
    bookmarks: [],
    archivedAt: null,
    createdAt: event.at,
    updatedAt: event.at,
  });
}

function applyProjectUpdated(projects: Map<ProjectId, Project>, event: ProjectUpdatedEvent): void {
  const existing = projects.get(event.projectId);
  if (!existing) return;
  const set = event.set;
  projects.set(event.projectId, {
    ...existing,
    title: set.title ?? existing.title,
    color: set.color !== undefined ? set.color : existing.color,
    imageUrl: set.imageUrl !== undefined ? set.imageUrl : (existing.imageUrl ?? null),
    description: set.description ?? existing.description ?? "",
    taskPrefix: set.taskPrefix
      ? availablePrefix(set.taskPrefix, projects.values(), event.projectId)
      : existing.taskPrefix,
    targetDate: set.targetDate !== undefined ? set.targetDate : (existing.targetDate ?? null),
    bookmarks: set.bookmarks ?? existing.bookmarks ?? [],
    ...(set.emailRules ? { emailRules: set.emailRules } : {}),
    archivedAt:
      set.archived === true
        ? (existing.archivedAt ?? event.at)
        : set.archived === false
          ? null
          : existing.archivedAt,
    updatedAt: event.at,
  });
}

function applyPageCreated(pages: Map<PageId, Page>, event: PageCreatedEvent): void {
  pages.set(event.pageId, {
    id: event.pageId,
    projectId: event.projectId,
    kind: event.kind,
    title: event.title,
    body: event.body,
    pinned: event.pinned ?? false,
    createdAt: event.at,
    updatedAt: event.at,
    deletedAt: null,
    lastReason: event.reason ?? null,
  });
}

function applyPageUpdated(pages: Map<PageId, Page>, event: PageUpdatedEvent): void {
  const existing = pages.get(event.pageId);
  if (!existing) return;
  const set = event.set;
  pages.set(event.pageId, {
    ...existing,
    title: set.title ?? existing.title,
    body: set.body ?? existing.body,
    pinned: set.pinned ?? existing.pinned,
    updatedAt: event.at,
    deletedAt:
      set.deleted === true
        ? (existing.deletedAt ?? event.at)
        : set.deleted === false
          ? null
          : existing.deletedAt,
    lastReason: event.reason ?? existing.lastReason,
  });
}

function applySkillSaved(skills: Map<SkillId, Skill>, event: SkillSavedEvent): void {
  const existing = skills.get(event.skillId);
  skills.set(event.skillId, {
    id: event.skillId,
    name: event.name,
    description: event.description,
    body: event.body,
    createdAt: existing?.createdAt ?? event.at,
    updatedAt: event.at,
    lastReason: event.reason ?? existing?.lastReason ?? null,
  });
}

function applySkillRemoved(skills: Map<SkillId, Skill>, event: SkillRemovedEvent): void {
  skills.delete(event.skillId);
}

function applyChatCreated(chats: Map<ChatId, Chat>, event: ChatCreatedEvent): void {
  // Offline devices can independently initialize the permanent thread.
  if (chats.has(event.chatId)) return;
  chats.set(event.chatId, {
    id: event.chatId,
    projectId: event.projectId,
    title: event.title ?? null,
    summary: null,
    headings: [],
    messages: [],
    createdAt: event.at,
    updatedAt: event.at,
  });
}

function applyChatMessage(chats: Map<ChatId, Chat>, event: ChatMessageEvent): void {
  const existing = chats.get(event.chatId);
  if (!existing) return;
  const without = existing.messages.filter((message) => message.id !== event.messageId);
  chats.set(event.chatId, {
    ...existing,
    messages: [
      ...without,
      {
        id: event.messageId,
        role: event.role,
        text: event.text,
        at: event.at,
        ...(event.deliverables && event.deliverables.length > 0
          ? { deliverables: event.deliverables }
          : {}),
      },
    ].toSorted((a, b) => {
      if (a.at < b.at) return -1;
      if (a.at > b.at) return 1;
      if (a.id < b.id) return -1;
      if (a.id > b.id) return 1;
      return 0;
    }),
    updatedAt: event.at,
  });
}

function applyChatUpdated(chats: Map<ChatId, Chat>, event: ChatUpdatedEvent): void {
  const existing = chats.get(event.chatId);
  if (!existing) return;
  const set = event.set;
  chats.set(event.chatId, {
    ...existing,
    title: set.title !== undefined ? set.title : existing.title,
    summary: set.summary !== undefined ? set.summary : existing.summary,
    headings: set.headings ?? existing.headings ?? [],
    updatedAt: event.at,
  });
}

export type FoldedEntities = {
  readonly reviewItems: ReadonlyMap<string, ReviewItem>;
  readonly days: ReadonlyMap<string, Day>;
  readonly dayEntries: ReadonlyMap<string, DayEntry>;
  readonly workIntervals: ReadonlyMap<string, WorkInterval>;
  readonly stackTemplates: ReadonlyMap<string, StackTemplate>;
  readonly stackPreferences: ReadonlyMap<string, StackPreferences>;
  readonly projects: ReadonlyMap<ProjectId, Project>;
  readonly tasks: ReadonlyMap<TaskId, Task>;
  readonly pages: ReadonlyMap<PageId, Page>;
  readonly chats: ReadonlyMap<ChatId, Chat>;
  readonly contacts: ReadonlyMap<ContactId, Contact>;
  readonly skills: ReadonlyMap<SkillId, Skill>;
  readonly events: readonly Event[];
  readonly skippedLines: number;
};

function emptyFolded(skippedLines = 0): FoldedEntities {
  return {
    ...copyStackMaps(),
    reviewItems: new Map(),
    projects: new Map(),
    tasks: new Map(),
    pages: new Map(),
    chats: new Map(),
    contacts: new Map(),
    skills: new Map(),
    events: [],
    skippedLines,
  };
}

/** Apply a sorted, deduped event stream onto entity maps (last write wins per field). */
export function foldEvents(events: readonly Event[]): FoldedEntities {
  const ordered = dedupeAndSortEvents(events);
  const projects = new Map<ProjectId, Project>();
  const tasks = new Map<TaskId, Task>();
  const pages = new Map<PageId, Page>();
  const chats = new Map<ChatId, Chat>();
  const contacts = new Map<ContactId, Contact>();
  const skills = new Map<SkillId, Skill>();
  const stack = copyStackMaps();
  const reviewItems = new Map<string, ReviewItem>();

  const numberFor = taskNumberAllocator();
  for (const event of ordered) {
    applyStackEvent(stack, event);
    applyReviewEvent(reviewItems, event);
    switch (event.type) {
      case "project.created":
        applyProjectCreated(projects, event);
        break;
      case "project.updated":
        applyProjectUpdated(projects, event);
        break;
      case "task.created":
        applyTaskCreated(tasks, event);
        numberFor(event.projectId, event.taskId);
        break;
      case "task.updated":
        applyTaskUpdated(tasks, event);
        if (event.set.projectId !== undefined && tasks.has(event.taskId))
          numberFor(event.set.projectId, event.taskId);
        break;
      case "page.created":
        applyPageCreated(pages, event);
        break;
      case "page.updated":
        applyPageUpdated(pages, event);
        break;
      case "contact.changed":
        applyContactChange(contacts, event);
        break;
      case "skill.saved":
        applySkillSaved(skills, event);
        break;
      case "skill.removed":
        applySkillRemoved(skills, event);
        break;
      case "chat.created":
        applyChatCreated(chats, event);
        break;
      case "chat.message":
        applyChatMessage(chats, event);
        break;
      case "chat.updated":
        applyChatUpdated(chats, event);
        break;
    }
  }

  for (const [id, task] of tasks) {
    const project = task.projectId ? projects.get(task.projectId) : undefined;
    const prefix = project?.taskPrefix ?? UNASSIGNED_PREFIX;
    const number = numberFor(task.projectId, id);
    tasks.set(id, { ...task, taskCode: `${prefix}-${String(number).padStart(3, "0")}` });
  }
  reconcileTerminalIntervals(stack, ordered);
  return {
    ...stack,
    reviewItems,
    projects,
    tasks,
    pages,
    chats,
    contacts,
    skills,
    events: ordered,
    skippedLines: 0,
  };
}

/** Fold JSONL lines into entity state. Unknown/invalid lines are skipped. */
export function foldEventLines(lines: readonly string[]): FoldedEntities {
  const parsed: Event[] = [];
  let skippedLines = 0;
  for (const line of lines) {
    const result = parseEventLine(line);
    if (!result.ok) {
      if (result.reason === "invalid") skippedLines += 1;
      continue;
    }
    parsed.push(result.event);
  }
  const folded = foldEvents(parsed);
  return { ...folded, skippedLines };
}

export function foldTaskEvents(events: readonly Event[]): ReadonlyMap<TaskId, Task> {
  return foldEvents(events.filter((event) => event.type.startsWith("task."))).tasks;
}

export function foldProjectEvents(events: readonly Event[]): ReadonlyMap<ProjectId, Project> {
  return foldEvents(events.filter((event) => event.type.startsWith("project."))).projects;
}

export function foldPageEvents(events: readonly Event[]): ReadonlyMap<PageId, Page> {
  return foldEvents(events.filter((event) => event.type.startsWith("page."))).pages;
}

export function foldChatEvents(events: readonly Event[]): ReadonlyMap<ChatId, Chat> {
  return foldEvents(events.filter((event) => event.type.startsWith("chat."))).chats;
}

export function encodeEvent(event: Event): string {
  return `${JSON.stringify(event)}\n`;
}

export { emptyFolded };
