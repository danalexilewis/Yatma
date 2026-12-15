import { Schema, Struct } from "effect";
import type { BatchCommand } from "./batch.ts";
import { ReminderTime, type Contact, type Expectation } from "./contacts.ts";
import { ContactId, EventId, ProjectId, TaskId } from "./ids.ts";
import { isOpenTask } from "./rules.ts";
import {
  CalendarDate,
  Notes,
  Placement,
  ProjectUpdateInput,
  Reason,
  TaskCreateInput,
  TaskStatus,
  TaskUpdateInput,
  Title,
  Project,
  Task,
} from "./schemas.ts";

const Reference = Schema.String.check(Schema.isPattern(/^\$[a-zA-Z][a-zA-Z0-9_-]{0,31}$/));
const ProjectReference = Schema.Union([ProjectId, Reference]);
const ContactReference = Schema.Union([ContactId, Reference]);
const ref = Schema.optionalKey(Reference);
const projectId = Schema.optionalKey(Schema.NullOr(ProjectReference));
const title = Title.check(Schema.isPattern(/\S/));
const text = Notes.check(Schema.isPattern(/\S/));
// Optional keys on JSON input must not advertise null unless the domain accepts it.
function optionalInput<S extends Schema.Constraint>(field: Schema.optional<S>) {
  return Schema.optionalKey(Schema.required(field));
}

const task = TaskCreateInput.fields;
const project = ProjectUpdateInput.fields;
const projectDetails = {
  description: optionalInput(project.description),
  color: optionalInput(project.color),
  targetDate: optionalInput(project.targetDate),
  taskPrefix: optionalInput(project.taskPrefix),
};
const taskDetails = {
  projectId,
  notes: optionalInput(task.notes),
  tags: optionalInput(task.tags),
  priority: optionalInput(task.priority),
  estimateMinutes: optionalInput(task.estimateMinutes),
  dueDate: optionalInput(task.dueDate),
  scheduledDate: Schema.optionalKey(
    Schema.NullOr(Schema.Union([CalendarDate, Schema.Literal("")])),
  ),
};

export const WorkspaceOperation = Schema.Union([
  Schema.Struct({ op: Schema.Literal("create_project"), ref, title, ...projectDetails }),
  Schema.Struct({
    op: Schema.Literal("update_project"),
    projectId: ProjectId,
    title: Schema.optionalKey(title),
    ...projectDetails,
  }),
  Schema.Struct({ op: Schema.Literal("create_task"), title, ...taskDetails }),
  Schema.Struct({
    op: Schema.Literal("update_task"),
    taskId: TaskId,
    title: Schema.optionalKey(title),
    ...taskDetails,
    status: optionalInput(TaskUpdateInput.fields.status),
    placement: Schema.optionalKey(Placement),
    actualMinutes: optionalInput(TaskUpdateInput.fields.actualMinutes),
  }),
  Schema.Struct({ op: Schema.Literal("start_task"), taskId: TaskId }),
  Schema.Struct({
    op: Schema.Literal("complete_task"),
    taskId: TaskId,
    actualMinutes: optionalInput(TaskUpdateInput.fields.actualMinutes),
  }),
  Schema.Struct({ op: Schema.Literal("create_contact"), ref, name: title, projectId }),
  Schema.Struct({
    op: Schema.Literal("link_contact"),
    contactId: ContactReference,
    projectId: ProjectReference,
  }),
  Schema.Struct({
    op: Schema.Literal("create_expectation"),
    contactId: ContactReference,
    projectId,
    text,
    dueDate: CalendarDate,
    reminderTime: Schema.optionalKey(ReminderTime),
  }),
  Schema.Struct({
    op: Schema.Literal("update_expectation"),
    contactId: ContactId,
    expectationId: EventId,
    projectId,
    text: Schema.optionalKey(text),
    dueDate: Schema.optionalKey(CalendarDate),
    reminderTime: Schema.optionalKey(Schema.NullOr(ReminderTime)),
  }),
  Schema.Struct({
    op: Schema.Literal("fulfill_expectation"),
    contactId: ContactId,
    expectationId: EventId,
  }),
]);

export const WorkspaceChanges = Schema.Struct({
  reason: Reason.check(Schema.isPattern(/\S/)),
  ops: Schema.Array(WorkspaceOperation).check(Schema.isMinLength(1), Schema.isMaxLength(30)),
});
export type WorkspaceChanges = typeof WorkspaceChanges.Type;
export const ListWorkspaceTasks = Schema.Struct({
  status: Schema.optionalKey(TaskStatus),
  projectId: Schema.optionalKey(Schema.NullOr(ProjectId)),
  includeRecentDone: Schema.optionalKey(Schema.Boolean),
});
export const ListWorkspaceProjects = Schema.Struct({
  includeArchived: Schema.optionalKey(Schema.Boolean),
});
export const ListWorkspaceContacts = Schema.Struct({
  name: Schema.optionalKey(Title),
  projectId: Schema.optionalKey(ProjectId),
});
export const ListWorkspaceExpectations = Schema.Struct({
  contactId: Schema.optionalKey(ContactId),
  projectId: Schema.optionalKey(ProjectId),
  dueThrough: Schema.optionalKey(CalendarDate),
  includeFulfilled: Schema.optionalKey(Schema.Boolean),
});

const count = Schema.Number.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(0));
export const WorkspaceTaskList = Schema.Struct({
  tasks: Schema.Array(
    Task.mapFields(
      Struct.pick([
        "id",
        "title",
        "status",
        "projectId",
        "priority",
        "scheduledDate",
        "dueDate",
        "estimateMinutes",
        "actualMinutes",
      ]),
    ),
  ),
  total: count,
});
export const WorkspaceProjectList = Schema.Struct({
  projects: Schema.Array(
    Project.mapFields(Struct.pick(["id", "title", "targetDate", "archivedAt"])),
  ),
});
export const WorkspaceContactList = Schema.Struct({
  contacts: Schema.Array(
    Schema.Struct({ id: ContactId, name: Title, projectIds: Schema.Array(ProjectId) }),
  ),
});
export const WorkspaceExpectationList = Schema.Struct({
  expectations: Schema.Array(
    Schema.Struct({
      id: EventId,
      contactId: ContactId,
      name: Title,
      text: Notes,
      projectId: Schema.NullOr(ProjectId),
      dueDate: Schema.NullOr(CalendarDate),
      reminderTime: Schema.NullOr(ReminderTime),
      fulfilledAt: Schema.NullOr(Schema.String),
    }),
  ),
});
export const WorkspaceWriteResult = Schema.Struct({
  ok: Schema.Literal(true),
  summary: Schema.String,
  eventCount: count,
  created: Schema.Array(
    Schema.Struct({
      kind: Schema.String,
      id: Schema.String,
      title: Schema.String,
      ref: Schema.optional(Reference),
    }),
  ),
});

type Workspace = {
  readonly projects: ReadonlyMap<ProjectId, Project>;
  readonly tasks: ReadonlyMap<TaskId, Task>;
  readonly contacts?: ReadonlyMap<ContactId, Contact>;
};

type WorkspaceIds = {
  readonly project: () => ProjectId;
  readonly task: () => TaskId;
  readonly contact: () => ContactId;
  readonly expectation: () => EventId;
};

/** Resolve turn-local references to real IDs. The batch writer validates and commits the whole plan. */
export function planWorkspaceChanges(
  workspace: Workspace,
  input: WorkspaceChanges,
  ids: WorkspaceIds,
) {
  const reason = input.reason.trim();
  const commands: BatchCommand[] = [];
  const projects = new Map<string, ProjectId>();
  const contacts = new Map<string, ContactId>();
  const created: { kind: string; id: string; ref?: string | undefined; title: string }[] = [];
  const names = new Set(
    Array.from(workspace.contacts?.values() ?? [], (c) => c.name.trim().toLowerCase()),
  );
  const links = new Set<string>();
  const changedEntries = new Set<EventId>();

  function resolveProject(value: string | null | undefined) {
    if (!value) return value === null ? null : undefined;
    const id = projects.get(value) ?? (Schema.is(ProjectId)(value) ? value : undefined);
    if (!id) throw new Error("Unknown project ref. Create the project earlier in this call.");
    if (!projects.has(value) && !workspace.projects.get(id))
      throw new Error("Unknown project. Call list_projects.");
    if (workspace.projects.get(id)?.archivedAt) throw new Error("Choose an active project.");
    return id;
  }
  function resolveContact(value: string) {
    const id = contacts.get(value) ?? (Schema.is(ContactId)(value) ? value : undefined);
    if (!id) throw new Error("Unknown contact ref. Create the person earlier in this call.");
    if (!contacts.has(value) && !workspace.contacts?.has(id))
      throw new Error("Unknown contact. Call list_contacts.");
    return id;
  }
  function link(contactId: ContactId, projectId: ProjectId | null | undefined) {
    if (!projectId || workspace.contacts?.get(contactId)?.projectIds.includes(projectId)) return;
    const key = contactId + ":" + projectId;
    if (links.has(key)) return;
    links.add(key);
    commands.push({
      type: "contact.change",
      contactId,
      reason,
      change: { kind: "project", projectId, linked: true },
    });
  }

  for (const op of input.ops) {
    if ("ref" in op && op.ref && (projects.has(op.ref) || contacts.has(op.ref)))
      throw new Error("Use a unique ref for each new project or contact.");
    if ("taskId" in op) {
      const existing = workspace.tasks.get(op.taskId);
      if (!existing || existing.deletedAt) throw new Error("Unknown task. Call list_tasks.");
    }
    switch (op.op) {
      case "create_project": {
        const id = ids.project();
        if (op.ref) projects.set(op.ref, id);
        const { op: _, ref, title, color, ...details } = op;
        commands.push({
          type: "project.create",
          projectId: id,
          input: { title, color: color ?? null, reason },
        });
        if (Object.keys(details).length)
          commands.push({ type: "project.update", input: { projectId: id, ...details, reason } });
        created.push({ kind: "project", id, ref, title });
        break;
      }
      case "update_project": {
        const { op: _, ...fields } = op;
        resolveProject(op.projectId);
        commands.push({ type: "project.update", input: { ...fields, reason } });
        break;
      }
      case "create_task":
      case "update_task": {
        const { op: _, projectId, scheduledDate, ...fields } = op;
        const changes = {
          ...(projectId !== undefined ? { projectId: resolveProject(projectId) } : {}),
          ...(scheduledDate !== undefined ? { scheduledDate: scheduledDate || null } : {}),
          reason,
        };
        if (op.op === "create_task") {
          const id = ids.task();
          commands.push({
            type: "task.create",
            taskId: id,
            input: { ...fields, title: op.title, ...changes },
          });
          created.push({ kind: "task", id, title: op.title });
        } else {
          const anchor = op.placement && "taskId" in op.placement ? op.placement.taskId : undefined;
          if (anchor) {
            const other = workspace.tasks.get(anchor);
            if (!other || !isOpenTask(other) || anchor === op.taskId)
              throw new Error("Choose another open task as the placement anchor.");
          }
          commands.push({
            type: "task.update",
            input: { ...fields, taskId: op.taskId, ...changes },
          });
        }
        break;
      }
      case "start_task":
      case "complete_task":
        commands.push({
          type: "task.update",
          input: {
            taskId: op.taskId,
            reason,
            status: op.op === "start_task" ? "in_progress" : "done",
            ...(op.op === "complete_task" ? { actualMinutes: op.actualMinutes } : {}),
          },
        });
        break;
      case "create_contact": {
        const name = op.name.trim();
        if (names.has(name.toLowerCase()))
          throw new Error("Contact name already exists. Call list_contacts to confirm the person.");
        names.add(name.toLowerCase());
        const id = ids.contact();
        if (op.ref) contacts.set(op.ref, id);
        commands.push({
          type: "contact.change",
          contactId: id,
          reason,
          change: { kind: "create", name, emails: [] },
        });
        link(id, resolveProject(op.projectId));
        created.push({ kind: "contact", id, ref: op.ref, title: name });
        break;
      }
      case "link_contact":
        link(resolveContact(op.contactId), resolveProject(op.projectId));
        break;
      case "create_expectation":
      case "update_expectation":
      case "fulfill_expectation": {
        const contactId = resolveContact(op.contactId);
        let previous: Expectation | undefined;
        if (op.op !== "create_expectation") {
          const entry = workspace.contacts
            ?.get(contactId)
            ?.entries.find((e) => e.id === op.expectationId);
          if (!entry || entry.kind !== "expectation" || entry.fulfilledAt)
            throw new Error("Choose an open expectation belonging to this contact.");
          if (changedEntries.has(entry.id))
            throw new Error("Combine changes to the same expectation in one operation.");
          changedEntries.add(entry.id);
          previous = entry;
        }
        if (op.op === "fulfill_expectation") {
          commands.push({
            type: "contact.change",
            contactId,
            reason,
            change: { kind: "fulfill", entryId: op.expectationId, fulfilled: true },
          });
          break;
        }
        const reminderTime =
          op.reminderTime === undefined ? previous?.reminderTime : op.reminderTime;
        const dueDate = op.dueDate ?? previous?.dueDate;
        const text = op.text ?? previous?.text;
        if (!dueDate || !text) throw new Error("A reminder needs a date and a description.");
        const projectId =
          op.projectId === undefined
            ? (previous?.projectId ?? null)
            : (resolveProject(op.projectId) ?? null);
        link(contactId, projectId);
        const id = previous?.id ?? ids.expectation();
        commands.push({
          type: "contact.change",
          contactId,
          reason,
          change: {
            kind: previous ? "editEntry" : "addEntry",
            entry: {
              kind: "expectation",
              id,
              dueDate,
              projectId,
              text,
              ...(reminderTime ? { reminderTime } : {}),
            },
          },
        });
        if (!previous) created.push({ kind: "expectation", id, title: text });
        break;
      }
    }
  }
  return { commands, created };
}
