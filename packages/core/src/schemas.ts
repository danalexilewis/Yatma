// Copyright (c) T3 Tools / MIT — adapted for Yatma
import * as Schema from "effect/Schema";
import { isCalendarDate } from "./dates.ts";

import {
  ChatId,
  DeliverableId,
  DeviceId,
  PageId,
  ProjectId,
  SkillId,
  TaskId,
  TrimmedNonEmptyString,
} from "./ids.ts";

export const IsoDateTime = Schema.String;
export type IsoDateTime = typeof IsoDateTime.Type;

export const TaskStatus = Schema.Literals(["todo", "in_progress", "done", "cancelled"]);
export type TaskStatus = typeof TaskStatus.Type;

export const Quadrant = Schema.Literals(["do", "schedule", "delegate", "eliminate"]);
export type Quadrant = typeof Quadrant.Type;

export const Title = TrimmedNonEmptyString.check(Schema.isMaxLength(200));
export type Title = typeof Title.Type;

/** Legacy heading/tag data, retained for reading and migrating v1 events. */
export const TaskTags = Schema.Array(Title).check(Schema.isMaxLength(20));

export const Notes = Schema.String.check(Schema.isMaxLength(2000));
export type Notes = typeof Notes.Type;

export const Reason = TrimmedNonEmptyString.check(Schema.isMaxLength(280));
export type Reason = typeof Reason.Type;

/** Calendar date without a time or timezone. */
// Keep the original v1 reader permissive; new commands validate real calendar dates.
export const DueDate = Schema.String.check(Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/));
export type DueDate = typeof DueDate.Type;
export const CalendarDate = Schema.String.check(
  Schema.makeFilter(
    (value: string) => isCalendarDate(value) || "Use a valid calendar date (YYYY-MM-DD)",
  ),
);

/** HTTPS image the person uploaded or that we stored from Open Graph. */
export const ImageUrl = Schema.String.check(
  Schema.isMaxLength(2048),
  Schema.isPattern(/^https:\/\/[^\s/]+(?:\/\S*)?$/),
);
export type ImageUrl = typeof ImageUrl.Type;

/** A saved project resource. Only web links may be opened by the client. */
export const ProjectBookmark = Schema.Struct({
  title: Title,
  url: Schema.String.check(
    Schema.isMaxLength(2048),
    Schema.isPattern(/^https?:\/\/[^\s/]+(?:\/\S*)?$/),
  ),
});
export type ProjectBookmark = typeof ProjectBookmark.Type;
export const ProjectBookmarks = Schema.Array(ProjectBookmark).check(Schema.isMaxLength(30));

/** Single mailbox, never a display name, wildcard, or domain rule. */
export const ProjectEmail = Schema.String.check(
  Schema.isMaxLength(254),
  Schema.isPattern(
    /^[a-z0-9!#$%&'+/=?^_\x60{|}~-]+(?:\.[a-z0-9!#$%&'+/=?^_\x60{|}~-]+)*@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/,
  ),
);
export const ProjectEmailRule = Schema.Union([
  Schema.Struct({ kind: Schema.Literal("address"), value: ProjectEmail }),
  Schema.Struct({
    kind: Schema.Literal("domain"),
    value: Schema.String.check(
      Schema.makeFilter((value) => Schema.is(ProjectEmail)("a@" + value) && !value.includes("@")),
    ),
  }),
  Schema.Struct({
    kind: Schema.Literal("subject"),
    value: Schema.String.check(
      Schema.isMaxLength(100),
      Schema.isPattern(/^[^"\\\x00-\x1f]+$/),
      Schema.makeFilter(
        (value) => value.trim().length > 0 && value === value.trim().toLowerCase(),
      ),
    ),
  }),
]);
export type ProjectEmailRule = typeof ProjectEmailRule.Type;
export const ProjectEmailRules = Schema.Array(ProjectEmailRule).check(
  Schema.isMaxLength(50),
  Schema.makeFilter(
    (rules) =>
      new Set(rules.map((rule) => rule.kind + ":" + rule.value)).size === rules.length ||
      "Duplicate email rule",
  ),
);

export const Position = TrimmedNonEmptyString;
export type Position = typeof Position.Type;

export const PageKind = Schema.Literals(["brief", "page"]);
export type PageKind = typeof PageKind.Type;

export const PageBody = Schema.String.check(Schema.isMaxLength(20_000));
export type PageBody = typeof PageBody.Type;

/** Lowercase letters, numbers, and hyphens. `create-skill` is reserved. */
export const SkillName = Schema.String.check(
  Schema.isPattern(/^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/),
  Schema.makeFilter((value: string) => value !== "create-skill" || "create-skill is reserved"),
);
export type SkillName = typeof SkillName.Type;

export const SkillDescription = TrimmedNonEmptyString.check(Schema.isMaxLength(120));
export type SkillDescription = typeof SkillDescription.Type;

export const SkillBody = TrimmedNonEmptyString.check(Schema.isMaxLength(1_000));
export type SkillBody = typeof SkillBody.Type;

export const SkillFields = Schema.Struct({
  name: SkillName,
  description: SkillDescription,
  body: SkillBody,
});
export type SkillFields = typeof SkillFields.Type;

export const Skill = Schema.Struct({
  id: SkillId,
  name: SkillName,
  description: SkillDescription,
  body: SkillBody,
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
  lastReason: Schema.NullOr(Reason),
});
export type Skill = typeof Skill.Type;

/** Exact pasteable or file text attached to a chat reply. */
export const DeliverableBody = Schema.String.check(
  Schema.makeFilter((value: string) => value.trim().length > 0 || "Body cannot be empty"),
  Schema.isMaxLength(20_000),
  Schema.makeFilter((value: string) => !value.includes("\0") || "Body must be text"),
);
export type DeliverableBody = typeof DeliverableBody.Type;

/** Basename only; markdown or plain text. */
export const DeliverableFilename = Schema.String.check(
  Schema.isPattern(/^[A-Za-z0-9][A-Za-z0-9._-]{0,78}\.(md|txt)$/),
);
export type DeliverableFilename = typeof DeliverableFilename.Type;

export const CopyDeliverable = Schema.Struct({
  id: DeliverableId,
  kind: Schema.Literal("copy"),
  title: Title,
  body: DeliverableBody,
});
export type CopyDeliverable = typeof CopyDeliverable.Type;

export const FileDeliverable = Schema.Struct({
  id: DeliverableId,
  kind: Schema.Literal("file"),
  title: Title,
  filename: DeliverableFilename,
  body: DeliverableBody,
});
export type FileDeliverable = typeof FileDeliverable.Type;

export const ChatDeliverable = Schema.Union([CopyDeliverable, FileDeliverable]);
export type ChatDeliverable = typeof ChatDeliverable.Type;

export const ChatDeliverables = Schema.Array(ChatDeliverable).check(
  Schema.isMinLength(1),
  Schema.isMaxLength(5),
);
export type ChatDeliverables = typeof ChatDeliverables.Type;

export const Actor = Schema.Union([
  Schema.Struct({
    kind: Schema.Literal("user"),
    deviceId: DeviceId,
  }),
  Schema.Struct({
    kind: Schema.Literal("agent"),
    chatId: ChatId,
    model: Schema.String,
  }),
]);
export type Actor = typeof Actor.Type;

export const Placement = Schema.Union([
  Schema.Struct({ kind: Schema.Literal("top") }),
  Schema.Struct({ kind: Schema.Literal("bottom") }),
  Schema.Struct({
    kind: Schema.Literal("before"),
    taskId: TaskId,
  }),
  Schema.Struct({
    kind: Schema.Literal("after"),
    taskId: TaskId,
  }),
]);
export type Placement = typeof Placement.Type;

export const TaskEstimateMinutes = Schema.NullOr(
  Schema.Number.check(Schema.isFinite(), Schema.isGreaterThan(0), Schema.isLessThanOrEqualTo(1440)),
);
/** Reported total across the whole task, which can span several days. */
export const ReportedMinutes = Schema.Number.check(Schema.isFinite(), Schema.isGreaterThan(0));
export const TaskActualMinutes = Schema.NullOr(ReportedMinutes);

/** A reminder is separate from a scheduled commitment and from the task's deadline. */
export const ReplyFollowUp = Schema.NullOr(
  Schema.Struct({
    since: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
    followUpOn: CalendarDate,
    replied: Schema.optional(Schema.Boolean),
  }),
);
export const TaskPriority = Schema.Literals(["high", "medium", "low"]);
export type TaskPriority = typeof TaskPriority.Type;
export const TaskContext = Schema.NullOr(Schema.String.check(Schema.isMaxLength(200)));

/** Plain checklist entries owned by a task, never independent tasks. */
export const TaskTodo = Schema.Struct({
  text: TrimmedNonEmptyString.check(Schema.isMaxLength(500)),
  done: Schema.Boolean,
});
export type TaskTodo = typeof TaskTodo.Type;
export const TaskTodos = Schema.Array(TaskTodo).check(Schema.isMaxLength(200));

export const TaskPrefix = Schema.String.check(Schema.isPattern(/^[A-Z]{3}$/));

export const Task = Schema.Struct({
  taskCode: Schema.optional(Schema.String),
  id: TaskId,
  projectId: Schema.NullOr(ProjectId),
  title: Title,
  tags: Schema.optional(TaskTags),
  notes: Notes,
  todos: Schema.optional(TaskTodos),
  estimateMinutes: Schema.optional(TaskEstimateMinutes),
  place: Schema.optional(TaskContext),
  mentalMode: Schema.optional(TaskContext),
  priority: Schema.optional(Schema.NullOr(TaskPriority)),
  scheduledDate: Schema.optional(Schema.NullOr(DueDate)),
  dueDate: Schema.NullOr(DueDate),
  actualMinutes: Schema.optional(TaskActualMinutes),
  replyFollowUp: Schema.optional(ReplyFollowUp),
  status: TaskStatus,
  /** Null means Inbox (not yet triaged into a quadrant). */
  quadrant: Schema.NullOr(Quadrant),
  /** Fractional order key; global across projects. */
  position: Position,
  /** Uploaded or stored cover; missing means resolve from the link/email/project. */
  imageUrl: Schema.optional(Schema.NullOr(ImageUrl)),
  createdAt: IsoDateTime,
  createdBy: Actor,
  updatedAt: IsoDateTime,
  completedAt: Schema.NullOr(IsoDateTime),
  deletedAt: Schema.NullOr(IsoDateTime),
  lastReason: Schema.NullOr(Reason),
});
export type Task = typeof Task.Type;

export const Project = Schema.Struct({
  taskPrefix: Schema.optional(TaskPrefix),
  id: ProjectId,
  title: Title,
  color: Schema.NullOr(Schema.String),
  description: Schema.optional(Notes),
  targetDate: Schema.optional(Schema.NullOr(DueDate)),
  bookmarks: Schema.optional(ProjectBookmarks),
  emailRules: Schema.optional(ProjectEmailRules),
  imageUrl: Schema.optional(Schema.NullOr(ImageUrl)),
  archivedAt: Schema.NullOr(IsoDateTime),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});
export type Project = typeof Project.Type;

export const Page = Schema.Struct({
  id: PageId,
  projectId: Schema.NullOr(ProjectId),
  kind: PageKind,
  title: Title,
  body: PageBody,
  pinned: Schema.Boolean,
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
  deletedAt: Schema.NullOr(IsoDateTime),
  lastReason: Schema.NullOr(Reason),
});
export type Page = typeof Page.Type;

export const ChatMessageRole = Schema.Literals(["user", "assistant", "system"]);
export type ChatMessageRole = typeof ChatMessageRole.Type;

export const ChatMessage = Schema.Struct({
  id: TrimmedNonEmptyString,
  role: ChatMessageRole,
  text: Schema.String,
  at: IsoDateTime,
  deliverables: Schema.optional(ChatDeliverables),
});
export type ChatMessage = typeof ChatMessage.Type;

export const Chat = Schema.Struct({
  id: ChatId,
  projectId: Schema.NullOr(ProjectId),
  title: Schema.NullOr(Title),
  summary: Schema.NullOr(Schema.String),
  headings: Schema.optional(TaskTags),
  messages: Schema.Array(ChatMessage),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});
export type Chat = typeof Chat.Type;

export const TaskCreateInput = Schema.Struct({
  projectId: Schema.optional(Schema.NullOr(ProjectId)),
  title: Title,
  tags: Schema.optional(TaskTags),
  notes: Schema.optional(Notes),
  todos: Schema.optional(TaskTodos),
  estimateMinutes: Schema.optional(TaskEstimateMinutes),
  place: Schema.optional(TaskContext),
  mentalMode: Schema.optional(TaskContext),
  priority: Schema.optional(Schema.NullOr(TaskPriority)),
  scheduledDate: Schema.optional(Schema.NullOr(CalendarDate)),
  dueDate: Schema.optional(Schema.NullOr(CalendarDate)),
  imageUrl: Schema.optional(Schema.NullOr(ImageUrl)),
  reason: Schema.optional(Reason),
});
export type TaskCreateInput = typeof TaskCreateInput.Type;

export const TaskUpdateInput = Schema.Struct({
  taskId: TaskId,
  projectId: Schema.optional(Schema.NullOr(ProjectId)),
  title: Schema.optional(Title),
  tags: Schema.optional(TaskTags),
  notes: Schema.optional(Notes),
  todos: Schema.optional(TaskTodos),
  estimateMinutes: Schema.optional(TaskEstimateMinutes),
  place: Schema.optional(TaskContext),
  mentalMode: Schema.optional(TaskContext),
  priority: Schema.optional(Schema.NullOr(TaskPriority)),
  scheduledDate: Schema.optional(Schema.NullOr(CalendarDate)),
  dueDate: Schema.optional(Schema.NullOr(CalendarDate)),
  actualMinutes: Schema.optional(TaskActualMinutes),
  replyFollowUp: Schema.optional(ReplyFollowUp),
  status: Schema.optional(TaskStatus),
  quadrant: Schema.optional(Schema.NullOr(Quadrant)),
  placement: Schema.optional(Placement),
  /** true deletes; false restores. */
  deleted: Schema.optional(Schema.Boolean),
  imageUrl: Schema.optional(Schema.NullOr(ImageUrl)),
  reason: Schema.optional(Reason),
});
export type TaskUpdateInput = typeof TaskUpdateInput.Type;

export const ProjectCreateInput = Schema.Struct({
  title: Title,
  color: Schema.optional(Schema.NullOr(Schema.String)),
  reason: Schema.optional(Reason),
});
export type ProjectCreateInput = typeof ProjectCreateInput.Type;

export const ProjectUpdateInput = Schema.Struct({
  taskPrefix: Schema.optional(TaskPrefix),
  projectId: ProjectId,
  title: Schema.optional(Title),
  color: Schema.optional(Schema.NullOr(Schema.String)),
  description: Schema.optional(Notes),
  targetDate: Schema.optional(Schema.NullOr(CalendarDate)),
  bookmarks: Schema.optional(ProjectBookmarks),
  emailRules: Schema.optional(ProjectEmailRules),
  imageUrl: Schema.optional(Schema.NullOr(ImageUrl)),
  archived: Schema.optional(Schema.Boolean),
  reason: Schema.optional(Reason),
});
export type ProjectUpdateInput = typeof ProjectUpdateInput.Type;

export const TaskUpdatedFields = Schema.Struct({
  projectId: Schema.optional(Schema.NullOr(ProjectId)),
  title: Schema.optional(Title),
  tags: Schema.optional(TaskTags),
  notes: Schema.optional(Notes),
  todos: Schema.optional(TaskTodos),
  estimateMinutes: Schema.optional(TaskEstimateMinutes),
  place: Schema.optional(TaskContext),
  mentalMode: Schema.optional(TaskContext),
  priority: Schema.optional(Schema.NullOr(TaskPriority)),
  scheduledDate: Schema.optional(Schema.NullOr(DueDate)),
  dueDate: Schema.optional(Schema.NullOr(DueDate)),
  actualMinutes: Schema.optional(TaskActualMinutes),
  replyFollowUp: Schema.optional(ReplyFollowUp),
  status: Schema.optional(TaskStatus),
  quadrant: Schema.optional(Schema.NullOr(Quadrant)),
  position: Schema.optional(Position),
  deleted: Schema.optional(Schema.Boolean),
  imageUrl: Schema.optional(Schema.NullOr(ImageUrl)),
});
export type TaskUpdatedFields = typeof TaskUpdatedFields.Type;

export const ProjectUpdatedFields = Schema.Struct({
  taskPrefix: Schema.optional(TaskPrefix),
  title: Schema.optional(Title),
  color: Schema.optional(Schema.NullOr(Schema.String)),
  description: Schema.optional(Notes),
  targetDate: Schema.optional(Schema.NullOr(DueDate)),
  bookmarks: Schema.optional(ProjectBookmarks),
  emailRules: Schema.optional(ProjectEmailRules),
  imageUrl: Schema.optional(Schema.NullOr(ImageUrl)),
  archived: Schema.optional(Schema.Boolean),
});
export type ProjectUpdatedFields = typeof ProjectUpdatedFields.Type;

export const PageUpdatedFields = Schema.Struct({
  title: Schema.optional(Title),
  body: Schema.optional(PageBody),
  pinned: Schema.optional(Schema.Boolean),
  deleted: Schema.optional(Schema.Boolean),
});
export type PageUpdatedFields = typeof PageUpdatedFields.Type;

export const ChatUpdatedFields = Schema.Struct({
  title: Schema.optional(Schema.NullOr(Title)),
  summary: Schema.optional(Schema.NullOr(Schema.String)),
  headings: Schema.optional(TaskTags),
});
export type ChatUpdatedFields = typeof ChatUpdatedFields.Type;
