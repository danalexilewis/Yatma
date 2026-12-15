import {
  TaskId,
  isOpenTask,
  planBatch,
  selectDayEntries,
  selectTodayTasks,
  sortTasksByPosition,
  stackDayId,
  type Actor,
  type BatchCommand,
  type FoldedEntities,
  type Task,
} from "@yatma/core";
import * as Result from "effect/Result";

export type MorningReviewAction =
  | { readonly kind: "add" | "remove" | "first" | "up" | "down"; readonly taskId: string }
  | { readonly kind: "before"; readonly taskId: string; readonly beforeTaskId: string };

function activeTasks(folded: FoldedEntities) {
  const ids = new Set<string>();
  for (const interval of folded.workIntervals.values()) {
    if (interval.endedAt !== null) continue;
    const taskId = folded.dayEntries.get(interval.entryId)?.taskId;
    if (taskId) ids.add(taskId);
  }
  return ids;
}

/** Propose recent unfinished scheduled work without creating tasks or changing the day. */
export function selectMorningSuggestions(folded: FoldedEntities, date: string): Task[] {
  const earliest = new Date(date + "T00:00:00Z");
  earliest.setUTCDate(earliest.getUTCDate() - 7);
  const since = earliest.toISOString().slice(0, 10);
  const active = activeTasks(folded);
  return sortTasksByPosition(
    [...folded.tasks.values()].filter(
      (task) =>
        isOpenTask(task) &&
        task.scheduledDate != null &&
        task.scheduledDate >= since &&
        task.scheduledDate < date &&
        !active.has(task.id),
    ),
  )
    .sort((left, right) => right.scheduledDate!.localeCompare(left.scheduledDate!))
    .slice(0, 3);
}

/** Identify the displayed list and its execution context for a later compare-and-apply. */
export function reviewFingerprint(
  folded: FoldedEntities,
  accountId: string | null,
  date: string,
  timezone: string,
) {
  const dayId = stackDayId(date, timezone);
  const version = (task: Task) => [task.id, task.updatedAt];
  return JSON.stringify([
    accountId,
    date,
    timezone,
    selectTodayTasks(folded, date, dayId).map(version),
    selectMorningSuggestions(folded, date).map(version),
    selectDayEntries(folded.dayEntries, dayId).map((entry) => [entry.id, entry.updatedAt]),
    [...activeTasks(folded)].sort(),
  ]);
}

/** Validate displayed actions and compile them against current day entries in the writer lock. */
export function planMorningReviewCommands(
  folded: FoldedEntities,
  actions: readonly MorningReviewAction[],
  context: {
    readonly date: string;
    readonly timezone: string;
    readonly now: string;
    readonly actor: Actor;
  },
): readonly BatchCommand[] {
  const { date, timezone } = context;
  const dayId = stackDayId(date, timezone);
  const today = new Set<string>(selectTodayTasks(folded, date, dayId).map((task) => task.id));
  const suggestions = new Set<string>(
    selectMorningSuggestions(folded, date).map((task) => task.id),
  );
  const active = activeTasks(folded);
  const commands: BatchCommand[] = [];
  for (const action of actions) {
    const taskId = TaskId.make(action.taskId);
    switch (action.kind) {
      case "add":
        if (!suggestions.delete(taskId))
          throw new Error("This task is no longer a suggestion. Review the latest list.");
        today.add(taskId);
        commands.push({ type: "task.update", input: { taskId, scheduledDate: date } });
        break;
      case "remove":
        if (active.has(taskId)) throw new Error("Stop this task in Today before removing it.");
        if (!today.delete(taskId)) throw new Error("This task is no longer planned for today.");
        commands.push({ type: "task.update", input: { taskId, scheduledDate: null } });
        break;
      default: {
        if (!today.has(taskId)) throw new Error("This task is no longer planned for today.");
        commands.push({ type: "day.ensure", date, timezone });
        const staged = planBatch(folded, commands, context);
        if (Result.isFailure(staged)) throw new Error(staged.failure.message);
        const entries = selectDayEntries(staged.success.finalSnapshot.dayEntries ?? [], dayId);
        const tasks = entries.filter((entry) => entry.taskId && today.has(entry.taskId));
        const index = tasks.findIndex((entry) => entry.taskId === taskId);
        const entry = tasks[index];
        if (!entry) throw new Error("This task cannot be reordered in today's plan.");
        let beforeEntryId: string | null;
        if (action.kind === "before") {
          const target = tasks.find((candidate) => candidate.taskId === action.beforeTaskId);
          if (!target) throw new Error("The task to move before is no longer planned for today.");
          if (target.id === entry.id || tasks[index + 1]?.id === target.id) break;
          beforeEntryId = target.id;
        } else if (action.kind === "down") {
          const next = tasks[index + 1];
          if (!next) break;
          beforeEntryId = entries[entries.indexOf(next) + 1]?.id ?? null;
        } else {
          if (index === 0) break;
          beforeEntryId = tasks[action.kind === "first" ? 0 : index - 1]!.id;
        }
        commands.push({ type: "day.move", entryId: entry.id, beforeEntryId });
      }
    }
  }
  return commands;
}
