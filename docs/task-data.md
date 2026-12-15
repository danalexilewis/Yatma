---
type: reference
id: task-data
title: "Task data for tool builders"
status: current
summary: "Task file contract, linked-folder behavior, validation example, and JSONL export for tool builders."
tags:
  - yatma
  - markdown
  - tasks
---

# Task data for tool builders

A task has a stable identity, a current state and a history of changes. If you're
building a simple file-based tool, start with the [Markdown example](examples/repair-bike.md)
and the [shared validator](#validate-a-task-file). If you're reading a Yatma
export, start with [replaying the journal](#replay-a-yatma-export).

Yatma uses one Markdown file per task and keeps event history for sync,
undo and JSON Lines (JSONL) export. The same frontmatter convention appears
in our [acceptance specs](specs/thread-task-widgets.spec.md).

## Use a workspace folder

Choose an empty workspace folder during phone setup. Yatma puts project files
in `projects/` and task files in `tasks/`, including unassigned and deleted
tasks. Edit between saves and return to the app to refresh. A task uses the
project's stable ID, so renaming a project or moving a task preserves links.
The private app folder keeps a copy and the journal. Reconnect the same
folder if asked for access. Disconnecting leaves your files in place.
Installed-device provider behavior still needs verification.

In browser dev mode, open **Settings → Workspace folder → Choose workspace
folder** in desktop Chrome or Edge on localhost or HTTPS. Choose an empty
folder. Yatma copies in your task and project Markdown and keeps the journal
and chat history in browser storage. If the browser asks for access again,
choose **Reconnect folder** and select the original folder.

To sync those documents, set up [Google Drive for desktop](https://support.google.com/drive/answer/10838124),
[iCloud Drive](https://support.apple.com/en-us/118443),
[Dropbox](https://help.dropbox.com/installs/locate-dropbox-folder), or
[OneDrive](https://support.microsoft.com/en-us/onedrive/sync-your-computer-s-files-and-folders-with-onedrive).
When the web dev server runs on this computer over HTTPS localhost, Yatma
suggests sync folders it finds in common locations or in desktop client
configuration. Copy a suggested path, create an empty Yatma subfolder there,
and approve it in your browser's folder picker. You can choose a different
name or location in the picker, including a custom sync folder. Browse to
**My Drive** for Google Drive or use the provider's entry in Finder or File
Explorer if your folder is absent from the suggestions.

> **Use one writer at a time.** Collaboration through shared drives is
> untested. Concurrent edits can overwrite work or create duplicate files.
> Everyone with access can read notes and deleted tasks. Keep a backup.

The app has stopped uploading task events to Cloudflare. Hosted agent setup
is paused while the new job protocol is evaluated. See the
[local tasks and agent plan](plans/local-tasks-durable-agents.md).

## App workspace

Look under `workspaces/personal/` or an account-specific folder inside Expo
Documents on native and origin-private browser storage on web. These are
app-managed locations.

- `tasks/<id>.md` contains an editable v2 task. A fresh v1 file with a new ID
  is accepted on reconciliation and expanded to v2.
- `projects/` contains editable project documents. `pages/`, `days/` and `skills/`
  contain generated read-only views. Editing these views stops reconciliation.
- `.yatma/state.json` contains event history, including chats, and private
  account metadata. It is required to resume the same workspace.
- `.yatma/transactions/` holds a temporary manifest and commit marker.
  Never edit these files. [Recovery](../apps/mobile/src/db/journal.ts) completes
  committed writes before the app exposes the next snapshot.

Edit task files between writes. On reopening, the [document adapter](../apps/mobile/src/db/documents.ts)
compares each task against its last accepted state and turns changes into
validated commands. Conflicting changes to the same field stop the write.
Keep the original folder when resolving a conflict. Use app commands for
deletion. External programs that ignore the lock may see a partial batch.

## One task, three representations

Suppose you want to repair a bike. You plan to work on it on Wednesday and
need it ready by Friday. On Wednesday you find the puncture and start the repair.

| Representation | Question it answers | Example |
| --- | --- | --- |
| Command | What do I want to change? | `task.update` asks to set the status to `in_progress`. |
| Event | What changed, when and by whom? | `task.updated` records the changed fields, actor and time. |
| Task | What should the UI show now? | The repair is in progress, scheduled for Wednesday and due Friday. |

The [core schemas](../packages/core/src/schemas.ts) define the fields. These
distinctions matter when two tools interpret the same record.

- **Identity.** Use the [task ID](../packages/core/src/ids.ts) for links and
  updates. A title can change and two tasks can share it. A task can belong to
  one project or have `projectId: null`. Each checklist item belongs to its
  parent task and has only `text` and `done`. Checking an item leaves the
  parent's status unchanged.
- **Progress and triage.** Status is `todo`, `in_progress` or `done`. Priority
  is `high`, `medium`, `low` or null. The separate `quadrant` field is `do`,
  `schedule`, `delegate`, `eliminate` or null (Inbox). A task can be in a
  project and still be in the Inbox.
- **Time.** `scheduledDate` is the planned work day. `dueDate` is the deadline.
  Both are calendar dates without a time zone. Keep them as strings so a
  time zone conversion can't move a deadline to the previous day.
- **History.** The fold derives fields such as `createdAt`, `updatedAt`,
  `completedAt` and `deletedAt` from events. Reopening a completed task clears
  `completedAt`. Deletion and restoration use a separate `deleted` flag on updates.

## Share the validation rules

Yatma's data contract is executable. An Effect schema describes accepted values
at runtime, and TypeScript derives the corresponding type from that schema.
Use the schema for the operation you're performing. For example, a create input
only requires a title, while an update requires a task ID.

```ts
import { TaskCreateInput, TaskUpdateInput } from "@yatma/core";
import * as Schema from "effect/Schema";

const validateCreate = Schema.decodeUnknownSync(TaskCreateInput);
const validateUpdate = Schema.decodeUnknownSync(TaskUpdateInput);

const create = validateCreate({ title: "Repair the bike", dueDate: "2026-12-18" });
const start = validateUpdate({ taskId: "t_00000001", status: "in_progress" });
const clearDeadline = validateUpdate({ taskId: "t_00000001", dueDate: null });
```

Omitting `dueDate` in `start` preserves the deadline. Passing null clears it.
The decoder throws for an impossible date such as `"2026-02-30"`. Use
`CalendarDate` for new input. The older v1 event reader accepts looser date
strings to keep historical events readable.

A valid ID can still point to a missing task. Both the
[app](../apps/mobile/src/application/mutations.ts) and the
[Worker](../apps/worker/src/application/mutations.ts) call
[`planBatch`](../packages/core/src/batch.ts) to check commands against the
current workspace before writing. For example, creation requires an unused
task ID and any referenced project must exist. New tasks start as `todo` in
the Inbox. `stampBatch` assigns event IDs and timestamps to the planned changes.

At the API boundary, the [sync contract](../packages/contracts/src/sync.ts)
uses `Schema.toStandardSchemaV1(SyncPushInput)`. **Standard Schema** gives
libraries a common way to call a validator. Yatma defines the actual fields
in [SyncPushInput](../packages/core/src/rpc.ts) and its nested
[Event union](../packages/core/src/events.ts). A client and server can share
those rules without maintaining separate lists of allowed values.

## Replay a Yatma export

The [export](../apps/mobile/src/db/database.ts) contains one JSON object per
line, including events for other entities such as chats. Treat the file as
private. Here are two example lines for the same repair.

```jsonl
{"v":1,"id":"01K00000000000000000000001","at":"2026-12-15T09:00:00Z","by":{"kind":"user","deviceId":"phone"},"type":"task.created","taskId":"t_00000001","projectId":null,"title":"Repair the bike","scheduledDate":"2026-12-16","dueDate":"2026-12-18","status":"todo","quadrant":null,"position":"n"}
{"v":1,"id":"01K00000000000000000000002","at":"2026-12-16T09:00:00Z","by":{"kind":"user","deviceId":"phone"},"type":"task.updated","taskId":"t_00000001","set":{"status":"in_progress"}}
```

Each event has its own `id`. Both refer to the same `taskId`. The
[fold](../packages/core/src/fold.ts) deduplicates by event ID, orders by
`at` then `id`, and applies each change. The second line changes only the
status, so both dates survive.

With dependencies installed, run this from `packages/core` using Node 24.
Replace the path with your export.

```sh
node --input-type=module - /path/to/yatma-events.jsonl <<'JS'
import { readFileSync } from "node:fs";
import { foldEventLines } from "@yatma/core";

const lines = readFileSync(process.argv[2], "utf8").split("\n");
const { tasks, skippedLines } = foldEventLines(lines);
if (skippedLines) throw new Error(`Skipped ${skippedLines} invalid event lines`);
for (const task of tasks.values()) {
  if (task.deletedAt === null) console.log(task.id, task.status, task.title);
}
JS
```

The example prints `t_00000001 in_progress Repair the bike`. The fold ignores
blank lines and counts malformed or unrecognized lines. Check that count
before relying on the result. For individual line diagnostics, use `parseEventLine`.

## Portable Markdown task format v1

Use one UTF-8 `.md` file per task. The [sample file](examples/repair-bike.md)
shows the repair with a checklist and notes. A tool can sort tasks by deadline
without interpreting prose, and a person can edit the notes in any text editor.

```md
---
type: task
version: 1
id: t_00000001
title: Repair the bike
status: in_progress
priority: high
scheduledDate: "2026-12-16"
dueDate: "2026-12-18"
todos:
  - text: Find the puncture
    done: true
  - text: Patch the tube
    done: false
---
Check the **rear wheel** before Friday's ride.
```

- Parse the opening YAML block between standalone `---` lines as one mapping.
  Reject duplicate keys. Quote dates to keep them strings. All shown keys are
  required. Use null for an unset priority or date and `[]` for no checklist.
- Preserve the remaining text as `notes`, including any later horizontal rules.
  The title and checklist live in the header only. Markdown checkboxes in the
  body are prose.
- Keep the ID across renames. Reject duplicate IDs in the same collection.
  The file's `version` evolves independently of the event envelope's `v`.

### Validate a task file

After splitting the file and parsing YAML, pass the mapping and body to one
decoder. The example runs in the Yatma workspace. `@yatma/core` is a private
workspace package. In another project, use the linked core schemas as a
reference for your own shared module.

```ts
import { CalendarDate, Notes, TaskId, TaskPriority, TaskStatus, TaskTodos, Title } from "@yatma/core";
import * as Schema from "effect/Schema";

const TaskFile = Schema.Struct({
  header: Schema.Struct({
    type: Schema.Literal("task"),
    version: Schema.Literal(1),
    id: TaskId,
    title: Title,
    status: TaskStatus,
    priority: Schema.NullOr(TaskPriority),
    scheduledDate: Schema.NullOr(CalendarDate),
    dueDate: Schema.NullOr(CalendarDate),
    todos: TaskTodos,
  }),
  notes: Notes,
});

type TaskFile = typeof TaskFile.Type;

export function validateTaskFile(header: unknown, notes: string): TaskFile {
  return Schema.decodeUnknownSync(TaskFile)({ header, notes }, { onExcessProperty: "error" });
}
```

A reader should reject `version: 2`, an unknown key such as `dueData`, or a
body longer than 2,000 characters. Report the error before rewriting the file
so an older editor can't silently drop a newer tool's fields.

This is a snapshot of selected fields. It omits project membership, ordering,
triage, history and other Yatma data. The app accepts this subset for new task IDs only. Preserve fields outside the file format. Keep the JSONL journal when
you need to reconstruct history.

## Try the local workspace implementation

The [folder demo](../spikes/transactional-markdown/README.md) works with new
local folders outside the app. The [shared schemas](../packages/core/src/taskDocument.ts)
export `decodeTaskDocument` and `TaskDocumentStandard` for a **flat** record
containing the YAML keys plus `notes`. The nested example above illustrates
the split between parsed header and body. The [codec](../spikes/transactional-markdown/codec.mjs)
handles that split for you. Keep each file at `tasks/<id>.md`.

Version 1 is the portable subset. Version 2 adds all fields of the core
[Task schema](../packages/core/src/schemas.ts), preserving omitted optional
keys. Both versions validate actual calendar dates. Invalid legacy dates stop
conversion. The [fixtures](../spikes/transactional-markdown/codec.test.mjs)
include a complete v2 task, empty lists, nulls, Unicode and rejection cases.

| In a managed v2 file | Editing rule |
| --- | --- |
| title, notes, todos, projectId, priority, status, quadrant, scheduledDate, dueDate, estimateMinutes, place, mentalMode, imageUrl | Edit values directly. Use null for nullable fields and an empty list to clear todos. Keep notes in the body. |
| id, type, version, taskCode, tags, position, createdAt, createdBy, updatedAt, completedAt, deletedAt, lastReason | Preserve these fields. Use application commands for placement and deletion. Legacy tags are retained. |

Create new tasks in the managed demo with a fresh v1 file or a create command.
The next successful refresh writes full v2 state. Changed headers are
canonicalized and lose YAML comments. Unchanged documents keep their original
bytes. Keep external edits between transactions. A missing file blocks refresh.
