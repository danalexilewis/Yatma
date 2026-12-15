import * as Schema from "effect/Schema";
import { CalendarDate, Task, TaskPriority, TaskTodos } from "./schemas.ts";

const date = Schema.NullOr(CalendarDate);

/** Portable interchange subset. Notes are the Markdown body in both versions. */
export const TaskDocumentV1 = Schema.Struct({
  type: Schema.Literal("task"),
  version: Schema.Literal(1),
  id: Task.fields.id,
  title: Task.fields.title,
  status: Task.fields.status,
  priority: Schema.NullOr(TaskPriority),
  scheduledDate: date,
  dueDate: date,
  todos: TaskTodos,
  notes: Task.fields.notes,
});
export type TaskDocumentV1 = typeof TaskDocumentV1.Type;

/** Complete snapshot. Reject impossible legacy calendar dates without changing event readers. */
export const TaskDocumentV2 = Schema.Struct({
  type: Schema.Literal("task"),
  version: Schema.Literal(2),
  ...Task.fields,
  scheduledDate: Schema.optionalKey(date),
  dueDate: date,
});
export type TaskDocumentV2 = typeof TaskDocumentV2.Type;

export const TaskDocument = Schema.Union([TaskDocumentV1, TaskDocumentV2]);
export type TaskDocument = typeof TaskDocument.Type;

const parseOptions = { onExcessProperty: "error", errors: "all" } as const;

/** Validate the combined header and body, reporting unsupported fields at any depth. */
export const decodeTaskDocument = Schema.decodeUnknownSync(TaskDocument, parseOptions);
export const TaskDocumentStandard = Schema.toStandardSchemaV1(TaskDocument, { parseOptions });
