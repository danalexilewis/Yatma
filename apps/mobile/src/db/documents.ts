import {
  BatchId,
  DeviceId,
  Notes,
  Project,
  ProjectUpdateInput,
  TaskUpdateInput,
  decodeTaskDocument,
  generateEventId,
  planBatch,
  stampBatch,
  type BatchCommand,
  type Event,
  type FoldedEntities,
  type Task,
  type TaskDocument,
  type TaskDocumentV2,
} from "@yatma/core";
import { Equal, Result, Schema } from "effect";
import { isMap, parseDocument, stringify } from "yaml";

type Files = Record<string, string>;

function parseMarkdown(path: string, text: string, bodyKey: string) {
  const block = /^---\r?\n([\s\S]*?\n)---(?:\r?\n|$)/.exec(text);
  if (!block) throw Error(`Missing YAML header in ${path}`);
  const document = parseDocument(block[1]!, { stringKeys: true, uniqueKeys: true });
  const problem = document.errors[0] ?? document.warnings[0];
  if (problem) throw Error(`${path}: ${problem.message}`);
  if (!isMap(document.contents) || document.has(bodyKey))
    throw Error(`Expected a mapping with ${bodyKey} in the Markdown body in ${path}`);
  const header: Record<string, unknown> = document.toJS({ maxAliasCount: 0 });
  return { ...header, [bodyKey]: text.slice(block[0].length) };
}

function parseTask(path: string, text: string): TaskDocument {
  const task = decodeTaskDocument(parseMarkdown(path, text, "notes"));
  if (path !== `tasks/${task.id}.md`) throw Error(`Task ID mismatch in ${path}`);
  return task;
}

const ProjectDocument = Schema.Struct({
  type: Schema.Literal("project"),
  version: Schema.Literal(1),
  ...Project.fields,
  color: Schema.optionalKey(Project.fields.color),
  description: Notes,
  targetDate: ProjectUpdateInput.fields.targetDate,
  archivedAt: Schema.optionalKey(Project.fields.archivedAt),
  createdAt: Schema.optionalKey(Project.fields.createdAt),
  updatedAt: Schema.optionalKey(Project.fields.updatedAt),
});
type ProjectDocument = typeof ProjectDocument.Type;

const decodeProjectDocument = Schema.decodeUnknownSync(ProjectDocument, {
  onExcessProperty: "error",
});

function parseProject(path: string, text: string): ProjectDocument {
  const project = decodeProjectDocument(parseMarkdown(path, text, "description"));
  if (path !== `projects/${project.id}.md`) throw Error(`Project ID mismatch in ${path}`);
  return project;
}

function projectSnapshot(project: Project): ProjectDocument {
  return decodeProjectDocument({
    type: "project",
    version: 1,
    ...project,
    description: project.description ?? "",
  });
}

function markdown(header: object, body: string): string {
  const yaml = stringify(header, {
    defaultKeyType: "PLAIN",
    defaultStringType: "QUOTE_DOUBLE",
    lineWidth: 0,
  });
  return `---\n${yaml}---\n${body}`;
}

function snapshot(task: Task): TaskDocumentV2 {
  return decodeTaskDocument({ type: "task", version: 2, ...task }) as TaskDocumentV2;
}

// These projections have no editor command protocol yet. Reject changed copies before publication.
function views(folded: FoldedEntities): Files {
  const files: Files = {};
  for (const { body, ...page } of folded.pages.values())
    files[`pages/${page.id}.md`] = markdown({ type: "page", version: 1, ...page }, body);
  for (const contact of folded.contacts.values())
    files[`contacts/${contact.id}.md`] = markdown({ type: "contact", version: 1, ...contact }, "");
  for (const { body, ...skill } of folded.skills.values())
    files[`skills/${skill.id}.md`] = markdown({ type: "skill", version: 1, ...skill }, body);
  for (const day of folded.days.values()) {
    const path = `days/${day.date}.md`;
    if (path in files) throw Error(`Duplicate day in ${path}`);
    const entries = [...folded.dayEntries.values()]
      .filter((entry) => entry.dayId === day.id)
      .sort((a, b) => (a.position < b.position ? -1 : a.position > b.position ? 1 : 0));
    const body = entries
      .map((entry) => `- ${entry.title} (${entry.allocationMinutes} min)\n`)
      .join("");
    files[path] = markdown({ type: "day", version: 1, ...day, entries }, body);
  }
  return files;
}

function checkViews(files: Files, previous: Files) {
  for (const [path, text] of Object.entries(previous)) {
    if (files[path] !== text) throw Error(`Missing or modified read-only document: ${path}`);
  }
}

/** Produce the complete desired workspace after reconciliation and keep untouched editor formatting. */
export function renderDocuments(
  files: Files,
  folded: FoldedEntities,
  baseline?: FoldedEntities,
): Files {
  const output = { ...files };
  if (baseline) {
    const previous = views(baseline);
    checkViews(files, previous);
    for (const path of Object.keys(previous)) delete output[path];
  }
  for (const [path, text] of Object.entries(views(folded))) {
    if (path in output && output[path] !== text) throw Error(`Document collision: ${path}`);
    output[path] = text;
  }
  for (const project of folded.projects.values()) {
    const path = `projects/${project.id}.md`;
    const record = projectSnapshot(project);
    const existing = files[path];
    if (existing !== undefined && Equal.equals(parseProject(path, existing), record)) continue;
    const { description, ...header } = record;
    const text = markdown(header, description);
    if (!Equal.equals(parseProject(path, text), record)) throw Error(`Lossy conversion in ${path}`);
    output[path] = text;
  }
  for (const task of folded.tasks.values()) {
    if (task.projectId && !folded.projects.has(task.projectId))
      throw Error(`Missing project document: ${task.projectId} (task ${task.id})`);
    const path = `tasks/${task.id}.md`;
    const record = snapshot(task);
    const existing = files[path];
    if (existing !== undefined && Equal.equals(parseTask(path, existing), record)) continue;
    const { notes, ...header } = record;
    const text = markdown(header, notes);
    if (!Equal.equals(parseTask(path, text), record)) throw Error(`Lossy conversion in ${path}`);
    output[path] = text;
  }
  return output;
}

const decodeUpdate = Schema.decodeUnknownSync(TaskUpdateInput, { onExcessProperty: "error" });
const decodeProjectUpdate = Schema.decodeUnknownSync(ProjectUpdateInput, {
  onExcessProperty: "error",
});

function projectChanges(
  record: ProjectDocument,
  baseline: FoldedEntities,
  incoming: FoldedEntities,
): BatchCommand[] {
  const projectId = record.id;
  const project = baseline.projects.get(projectId);
  const latest = incoming.projects.get(projectId);
  if (!project) {
    if (latest) throw Error(`New projects require a unique ID: ${projectId}`);
    const { title, color, description, taskPrefix, targetDate, bookmarks, imageUrl, archivedAt } =
      record;
    return [
      { type: "project.create", projectId, input: { title, color } },
      {
        type: "project.update",
        input: {
          projectId,
          description,
          taskPrefix,
          targetDate,
          bookmarks,
          emailRules: record.emailRules,
          imageUrl,
          archived: Boolean(archivedAt),
        },
      },
    ];
  }
  const before = projectSnapshot(project);
  const patch: Record<string, unknown> = {};
  for (const key of new Set([...Object.keys(before), ...Object.keys(record)])) {
    const field = key as keyof ProjectDocument;
    if (Equal.equals(before[field], record[field])) continue;
    if (!Object.hasOwn(ProjectUpdateInput.fields, field) || record[field] === undefined)
      throw Error(`Protected or omitted field: ${projectId}.${field}`);
    if (!latest || latest.archivedAt !== project.archivedAt)
      throw Error(`External edit conflict: ${projectId}`);
    const current =
      field === "description" ? (latest.description ?? "") : latest[field as keyof Project];
    if (Equal.equals(current, record[field])) continue;
    if (!Equal.equals(current, before[field]))
      throw Error(`External edit conflict: ${projectId}.${field}`);
    patch[field] = record[field];
  }
  return Object.keys(patch).length
    ? [{ type: "project.update", input: decodeProjectUpdate({ projectId, ...patch }) }]
    : [];
}

function changes(
  record: TaskDocument,
  baseline: FoldedEntities,
  incoming: FoldedEntities,
): BatchCommand[] {
  const taskId = record.id;
  const task = baseline.tasks.get(taskId);
  const latest = incoming.tasks.get(taskId);
  if (!task) {
    if (record.version !== 1 || latest)
      throw Error(`New tasks require a unique v1 document: ${taskId}`);
    const { type: _type, version: _version, id: _id, status, ...input } = record;
    const commands: BatchCommand[] = [{ type: "task.create", taskId, input }];
    if (status !== "todo") commands.push({ type: "task.update", input: { taskId, status } });
    return commands;
  }
  if (record.version !== 2) throw Error(`Expected v2 task: ${taskId}`);
  const before = snapshot(task);
  const patch: Record<string, unknown> = {};
  for (const key of new Set([...Object.keys(before), ...Object.keys(record)])) {
    const field = key as keyof TaskDocumentV2;
    if (Equal.equals(before[field], record[field])) continue;
    if (!Object.hasOwn(TaskUpdateInput.fields, field) || record[field] === undefined)
      throw Error(`Protected or omitted field: ${taskId}.${field}`);
    if (!latest || latest.deletedAt !== task.deletedAt)
      throw Error(`External edit conflict: ${taskId}`);
    const current = latest[field as keyof Task];
    if (Equal.equals(current, record[field])) continue;
    if (!Equal.equals(current, before[field]))
      throw Error(`External edit conflict: ${taskId}.${field}`);
    patch[field] = record[field];
  }
  return Object.keys(patch).length
    ? [{ type: "task.update", input: decodeUpdate({ taskId, ...patch }) }]
    : [];
}

/** Validate an entire editor snapshot and stamp one user batch against the incoming fold. */
export function reconcileDocuments(
  files: Files,
  baseline: FoldedEntities,
  incoming: FoldedEntities,
  deviceId: string,
): readonly Event[] {
  checkViews(files, views(baseline));
  for (const id of baseline.projects.keys()) {
    if (!Object.hasOwn(files, `projects/${id}.md`)) throw Error(`Missing project document: ${id}`);
  }
  for (const id of baseline.tasks.keys()) {
    if (!Object.hasOwn(files, `tasks/${id}.md`)) throw Error(`Missing task document: ${id}`);
  }
  const commands: BatchCommand[] = [];
  const projectIds = new Set(incoming.projects.keys());
  for (const [path, text] of Object.entries(files)) {
    if (!path.startsWith("projects/") || !path.endsWith(".md")) continue;
    const project = parseProject(path, text);
    commands.push(...projectChanges(project, baseline, incoming));
    projectIds.add(project.id);
  }
  for (const [path, text] of Object.entries(files)) {
    if (!path.startsWith("tasks/") || !path.endsWith(".md")) continue;
    const task = parseTask(path, text);
    if (task.version === 2 && task.projectId && !projectIds.has(task.projectId))
      throw Error(`Missing project document: ${task.projectId} (task ${task.id})`);
    commands.push(...changes(task, baseline, incoming));
  }
  if (!commands.length) return [];
  const now = new Date().toISOString();
  const plan = planBatch(incoming, commands, {
    actor: { kind: "user", deviceId: DeviceId.make(deviceId) },
    batchId: BatchId.make(`markdown:${generateEventId()}`),
    now,
  });
  if (Result.isFailure(plan)) throw Error(plan.failure.message);
  const stamped = stampBatch(plan.success.drafts, {
    now,
    observedMaxAt: incoming.events.at(-1)?.at,
    eventIds: plan.success.drafts.map(() => generateEventId()),
  });
  if (Result.isFailure(stamped)) throw Error(stamped.failure.message);
  return stamped.success;
}
