import { splitAssistantReply, threadMessageKey, type ThreadMessage } from "@yatma/core";

import { parseMessageParts, type TimelineRow } from "./messageParts";

const BACKLOG_SUMMARY =
  /^Your open backlog: \d+ tasks? \(\d+ to do, \d+ in progress\)\./;

export type TaskListSummaryRow = {
  readonly kind: "taskListSummary";
  readonly key: string;
  readonly entry: ThreadMessage;
  readonly taskIds: readonly string[];
  readonly expanded: boolean;
};

export type PresentedTimelineRow = TimelineRow | TaskListSummaryRow;

function taskPartsFor(entry: ThreadMessage) {
  const body =
    entry.message.role === "assistant"
      ? splitAssistantReply(entry.message.text).body
      : entry.message.text;
  return parseMessageParts(body).flatMap((part) =>
    part.kind === "task" ? [part.taskId] : [],
  );
}

function isTaskPart(row: TimelineRow): boolean {
  return row.kind === "part" && row.part.kind === "task";
}

function taskIdsFromGroup(group: readonly TimelineRow[]): string[] {
  return group.flatMap((row) =>
    row.kind === "part" && row.part.kind === "task" ? [row.part.taskId] : [],
  );
}

function groupKey(group: readonly TimelineRow[]): string {
  return threadMessageKey(group[0]!.entry);
}

/** Two or more task blocks, or a one-task `/list` receipt. */
export function isTaskListMessage(entry: ThreadMessage): boolean {
  const taskIds = taskPartsFor(entry);
  if (taskIds.length >= 2) return true;
  return taskIds.length === 1 && BACKLOG_SUMMARY.test(entry.message.text);
}

/** Newest task list in the full thread, including messages outside the visible page. */
export function latestTaskListMessageKey(
  messages: readonly ThreadMessage[],
): string | null {
  let latest: string | null = null;
  for (const entry of messages) {
    if (isTaskListMessage(entry)) latest = threadMessageKey(entry);
  }
  return latest;
}

function isBacklogSummaryLines(row: TimelineRow): boolean {
  if (row.kind !== "lines") return false;
  const text = row.parts
    .flatMap((part) => part.parts.map((item) => (item.kind === "text" ? item.text : "")))
    .join("\n");
  return BACKLOG_SUMMARY.test(text);
}

/** A `/list` receipt or a reply that is only task blocks, so adjacent ones can merge. */
function isListOnlyGroup(group: readonly TimelineRow[]): boolean {
  const entry = group[0]?.entry;
  if (!entry || !isTaskListMessage(entry)) return false;
  return group.every(
    (row) =>
      row.kind === "heading" || isBacklogSummaryLines(row) || isTaskPart(row),
  );
}

function splitMessageGroups(rows: readonly TimelineRow[]): TimelineRow[][] {
  const groups: TimelineRow[][] = [];
  let index = 0;
  while (index < rows.length) {
    const key = threadMessageKey(rows[index]!.entry);
    let end = index + 1;
    while (end < rows.length && threadMessageKey(rows[end]!.entry) === key) end += 1;
    groups.push(rows.slice(index, end));
    index = end;
  }
  return groups;
}

/** Latest list order first; earlier unique tasks append. */
function uniqueTaskRowsNewestFirst(groups: readonly (readonly TimelineRow[])[]): TimelineRow[] {
  const seen = new Set<string>();
  const unique: TimelineRow[] = [];
  for (let index = groups.length - 1; index >= 0; index -= 1) {
    for (const row of groups[index]!) {
      if (row.kind !== "part" || row.part.kind !== "task") continue;
      if (seen.has(row.part.taskId)) continue;
      seen.add(row.part.taskId);
      unique.push(row);
    }
  }
  return unique;
}

function presentGroup(
  group: readonly TimelineRow[],
  latestKey: string | null,
  expandedKeys: ReadonlySet<string>,
): PresentedTimelineRow[] {
  const entry = group[0]?.entry;
  if (!entry || !isTaskListMessage(entry)) return [...group];
  const key = threadMessageKey(entry);
  if (key === latestKey) return [...group];
  const expanded = expandedKeys.has(key);
  const taskIds = taskIdsFromGroup(group);
  const summary: TaskListSummaryRow = {
    kind: "taskListSummary",
    key: JSON.stringify([entry.chatId, entry.message.id, "taskListSummary"]),
    entry,
    taskIds,
    expanded,
  };
  const heading = group.filter((row) => row.kind === "heading");
  const before: TimelineRow[] = [];
  const tasks: TimelineRow[] = [];
  const after: TimelineRow[] = [];
  let seenTask = false;
  for (const row of group) {
    if (row.kind === "heading" || isBacklogSummaryLines(row)) continue;
    if (isTaskPart(row)) {
      seenTask = true;
      tasks.push(row);
      continue;
    }
    if (!seenTask) before.push(row);
    else after.push(row);
  }
  if (!expanded) return [...heading, ...before, summary, ...after];
  return [...heading, ...before, summary, ...tasks, ...after];
}

function presentListCluster(
  groups: readonly (readonly TimelineRow[])[],
  latestKey: string | null,
  expandedKeys: ReadonlySet<string>,
): PresentedTimelineRow[] {
  const newest = groups[groups.length - 1]!;
  if (groups.length === 1) return presentGroup(newest, latestKey, expandedKeys);
  const newestEntry = newest[0]!.entry;
  const clusterKeys = groups.map((group) => groupKey(group));
  const taskRows = uniqueTaskRowsNewestFirst(groups).map((row) => ({
    ...row,
    entry: newestEntry,
  }));
  const taskIds = taskRows.flatMap((row) =>
    row.kind === "part" && row.part.kind === "task" ? [row.part.taskId] : [],
  );
  if (latestKey !== null && clusterKeys.includes(latestKey)) {
    const heading = newest.filter((row) => row.kind === "heading");
    const followups = newest.filter((row) => row.kind === "followups");
    return [...heading, ...taskRows, ...followups];
  }
  const expanded = clusterKeys.some((key) => expandedKeys.has(key));
  const heading = newest.filter((row) => row.kind === "heading");
  const summary: TaskListSummaryRow = {
    kind: "taskListSummary",
    key: JSON.stringify([newestEntry.chatId, newestEntry.message.id, "taskListSummary"]),
    entry: newestEntry,
    taskIds,
    expanded,
  };
  if (!expanded) return [...heading, summary];
  return [...heading, summary, ...taskRows];
}

/** Older task lists collapse; consecutive list-only receipts merge into one deduped list. */
export function presentTaskLists(
  rows: readonly TimelineRow[],
  input: {
    readonly latestKey: string | null;
    readonly expandedKeys: ReadonlySet<string>;
  },
): PresentedTimelineRow[] {
  const groups = splitMessageGroups(rows);
  const presented: PresentedTimelineRow[] = [];
  let index = 0;
  while (index < groups.length) {
    const group = groups[index]!;
    if (!isListOnlyGroup(group)) {
      presented.push(...presentGroup(group, input.latestKey, input.expandedKeys));
      index += 1;
      continue;
    }
    let end = index + 1;
    while (end < groups.length && isListOnlyGroup(groups[end]!)) end += 1;
    presented.push(
      ...presentListCluster(groups.slice(index, end), input.latestKey, input.expandedKeys),
    );
    index = end;
  }
  return presented;
}
