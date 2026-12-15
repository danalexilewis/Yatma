import {
  activeTaskIds,
  TaskId,
  addCalendarDays,
  isCalendarDate,
  latestPendingReply,
  selectMorningSuggestions,
  scheduledDateForPreset,
  taskDayEntryId,
  planBatch,
  selectDayEntries,
  selectTodayTasks,
  stackDayId,
  type Actor,
  type BatchCommand,
  type FoldedEntities,
  type Task,
} from "@yatma/core";
import * as Result from "effect/Result";

export type AddPlacement = "now" | "next" | "end";
export type MorningReviewAction =
  | {
      readonly kind: "add";
      readonly taskId: string;
      readonly minutes?: number;
      readonly placement?: AddPlacement;
    }
  | { readonly kind: "allocate"; readonly taskId: string; readonly minutes: number }
  | { readonly kind: "done" | "tomorrow" | "next_week"; readonly taskId: string }
  | { readonly kind: "cancel"; readonly taskId: string; readonly reason?: string }
  | { readonly kind: "remove" | "first" | "up" | "down"; readonly taskId: string }
  | { readonly kind: "defer"; readonly taskId: string; readonly date: string }
  | {
      readonly kind: "before" | "suggest";
      readonly taskId: string;
      readonly beforeTaskId: string | null;
    };

/** Identify the displayed list and its execution context for a later compare-and-apply. */
export function reviewFingerprint(
  folded: FoldedEntities,
  accountId: string | null,
  date: string,
  timezone: string,
  suggestions = selectMorningSuggestions(folded, date),
) {
  const dayId = stackDayId(date, timezone);
  const version = (task: Task) => [task.id, task.updatedAt];
  return JSON.stringify([
    accountId,
    date,
    timezone,
    selectTodayTasks(folded, date, dayId).map(version),
    folded.days.get(dayId)?.suggestionOrder,
    [...folded.reviewItems.values()]
      .filter((item) => item.taskId && folded.tasks.get(item.taskId)?.scheduledDate === date)
      .map((item) => [item.id, item.updatedAt]),
    suggestions.map((task) => [
      ...version(task),
      task.signal,
      task.replyFollowUp,
      task.items.map((item) => [item.id, item.sourceRevision, item.updatedAt, item.disposition]),
    ]),
    selectDayEntries(folded.dayEntries, dayId).map((entry) => [entry.id, entry.updatedAt]),
    [...folded.workIntervals.values()]
      .filter((interval) => interval.endedAt === null)
      .map((interval) => [interval.id, interval.entryId, interval.deviceId]),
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
    readonly intervalId?: string;
  },
): readonly BatchCommand[] {
  const { date, timezone } = context;
  const dayId = stackDayId(date, timezone);
  const today = new Set<string>(selectTodayTasks(folded, date, dayId).map((task) => task.id));
  const suggestions = new Map(
    selectMorningSuggestions(folded, date).map((task) => [task.id, task]),
  );
  const active = activeTaskIds(folded);
  const commands: BatchCommand[] = [];
  // Materialise the original positions before a compound edit changes membership.
  // Otherwise Undo can re-add a removed task at the end of an unvisited day.
  if (today.size && actions.length > 1 && !folded.days.has(dayId))
    commands.push({ type: "day.ensure", date, timezone });
  function stagedEntries() {
    commands.push({ type: "day.ensure", date, timezone });
    const staged = planBatch(folded, commands, context);
    if (Result.isFailure(staged)) throw new Error(staged.failure.message);
    return selectDayEntries(staged.success.finalSnapshot.dayEntries ?? [], dayId);
  }

  function decide(taskId: TaskId, add: boolean) {
    const suggestion = suggestions.get(taskId);
    if (!suggestion && (add || !today.has(taskId)))
      throw new Error("This task is no longer a suggestion. Review the latest list.");
    suggestions.delete(taskId);
    const items =
      suggestion?.items ??
      [...folded.reviewItems.values()].filter(
        (item) => item.taskId === taskId && item.disposition === "pending",
      );
    // Commit the whole set of messages with the task. Undo restores both in the same batch.
    for (const item of items) {
      commands.push({
        type: "review.decide",
        input: {
          id: item.id,
          expectedUpdatedAt: item.updatedAt,
          disposition: add ? "today" : "later",
          reason: add ? "Added to today in morning review" : "Handled in morning review",
          revisitOn: null,
        },
      });
    }
  }
  for (const action of actions) {
    const taskId = TaskId.make(action.taskId);
    switch (action.kind) {
      case "add": {
        decide(taskId, true);
        today.add(taskId);
        const estimate = folded.tasks.get(taskId)?.estimateMinutes;
        commands.push({
          type: "task.update",
          input: {
            taskId,
            scheduledDate: date,
            ...(estimate == null && action.minutes !== undefined
              ? { estimateMinutes: action.minutes }
              : {}),
          },
        });
        const entryId = taskDayEntryId(dayId, taskId);
        const previous = folded.dayEntries.get(entryId)?.allocationMinutes ?? estimate;
        if (action.minutes !== undefined && previous != null && previous !== action.minutes) {
          commands.push({ type: "day.ensure", date, timezone });
          commands.push({
            type: "day.update",
            entryId,
            set: { allocationMinutes: action.minutes },
          });
        }
        if (action.placement === "now") {
          if (context.actor.kind !== "user" || !context.intervalId)
            throw new Error("Start the timer from your own device.");
          commands.push({ type: "day.ensure", date, timezone });
          commands.push({
            type: "player.play",
            entryId,
            intervalId: context.intervalId,
            deviceId: context.actor.deviceId,
          });
        } else if (action.placement) {
          // Position relative to the whole queue, including breaks and standalone activities.
          const entries = stagedEntries();
          const remaining = entries.filter((entry) => entry.id !== entryId);
          const playing = [...folded.workIntervals.values()].find(
            (interval) => interval.endedAt === null && interval.dayId === dayId,
          );
          const index =
            action.placement === "end"
              ? remaining.length
              : remaining.findIndex((entry) => entry.id === playing?.entryId) + 1;
          if (entries[index]?.id !== entryId)
            commands.push({
              type: "day.move",
              entryId,
              beforeEntryId: remaining[index]?.id ?? null,
            });
        }
        break;
      }
      case "allocate": {
        if (!today.has(taskId)) throw new Error("This task is no longer planned for today.");
        const entryId = taskDayEntryId(dayId, taskId);
        if (folded.tasks.get(taskId)?.estimateMinutes == null)
          commands.push({
            type: "task.update",
            input: { taskId, estimateMinutes: action.minutes },
          });
        commands.push({ type: "day.ensure", date, timezone });
        commands.push({ type: "day.update", entryId, set: { allocationMinutes: action.minutes } });
        break;
      }
      case "defer":
      case "done":
      case "tomorrow":
      case "next_week":
      case "cancel": {
        if (active.has(taskId)) throw new Error("Pause this task in Today before moving it.");
        if (!suggestions.has(taskId) && action.kind !== "defer" && action.kind !== "cancel")
          throw new Error("This task is no longer a suggestion. Review the latest list.");
        decide(taskId, false);
        today.delete(taskId);
        if (action.kind === "done" || action.kind === "cancel") {
          commands.push({
            type: "task.update",
            input: {
              taskId,
              status: action.kind === "done" ? "done" : "cancelled",
              ...(action.kind === "cancel" && action.reason?.trim()
                ? { reason: action.reason.trim() }
                : {}),
            },
          });
        } else {
          const scheduledDate =
            action.kind === "defer"
              ? action.date
              : action.kind === "tomorrow"
                ? addCalendarDays(date, 1)
                : scheduledDateForPreset(date, "next_week");
          if (!scheduledDate || !isCalendarDate(scheduledDate) || scheduledDate <= date)
            throw new Error("Choose a date after today.");
          commands.push({ type: "task.update", input: { taskId, scheduledDate } });
        }
        break;
      }
      case "suggest": {
        const returned = today.has(taskId);
        if (active.has(taskId)) throw new Error("Pause this task in Today before moving it.");
        if (!returned && !suggestions.has(taskId))
          throw new Error("This task is no longer available.");
        const rows = [...suggestions.values()];
        const previouslyReturned = new Set(
          folded.days
            .get(dayId)
            ?.suggestionOrder?.filter((slot) => slot.returned)
            .map((slot) => slot.taskId),
        );
        const previous = rows.findIndex((row) => row.id === taskId);
        const order = rows
          .filter((row) => row.id !== taskId)
          .map((row) => ({
            taskId: row.id,
            returned: previouslyReturned.has(row.id),
            latest: row.latest,
          }));
        const index =
          action.beforeTaskId === null
            ? order.length
            : order.findIndex((slot) => slot.taskId === action.beforeTaskId);
        if (action.beforeTaskId === taskId || (previous === index && index >= 0)) break;
        if (index < 0) throw new Error("The suggestion to move before is no longer available.");
        const source = suggestions.get(taskId);
        order.splice(index, 0, {
          taskId,
          returned: returned || previouslyReturned.has(taskId),
          latest: source?.latest ?? latestPendingReply(taskId, folded.reviewItems.values()),
        });
        if (returned) {
          today.delete(taskId);
          commands.push({ type: "task.update", input: { taskId, scheduledDate: null } });
        }
        commands.push({ type: "day.suggestions", date, timezone, order });
        break;
      }
      case "remove":
        if (active.has(taskId)) throw new Error("Stop this task in Today before removing it.");
        if (!today.delete(taskId)) throw new Error("This task is no longer planned for today.");
        commands.push({ type: "task.update", input: { taskId, scheduledDate: null } });
        break;
      default: {
        if (!today.has(taskId)) throw new Error("This task is no longer planned for today.");
        const entries = stagedEntries();
        const tasks = entries.filter((entry) => entry.taskId && today.has(entry.taskId));
        const index = tasks.findIndex((entry) => entry.taskId === taskId);
        const entry = tasks[index];
        if (!entry) throw new Error("This task cannot be reordered in today's plan.");
        let beforeEntryId: string | null;
        if (action.kind === "before" && action.beforeTaskId === null) {
          if (index === tasks.length - 1) break;
          beforeEntryId = entries[entries.indexOf(tasks.at(-1)!) + 1]?.id ?? null;
        } else if (action.kind === "before") {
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
