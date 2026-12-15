import {
  deriveTaskTime,
  taskTimingSummary,
  type BatchCommand,
  type PlanBatchDraft,
  type FoldedEntities,
  type Task,
  type TaskId,
} from "@yatma/core";

export type TimeRequest = {
  readonly reported: number;
  readonly tasks: readonly {
    readonly task: Task;
    readonly updatedAt: string | undefined;
    readonly trackedSeconds: number;
  }[];
};

export type TimeReport = {
  readonly taskId: TaskId;
  readonly updatedAt: string | undefined;
  readonly minutes: number;
};

/** Ask only for actual completions in the planned batch, including linked player entries. */
export function missingTimes(
  folded: FoldedEntities,
  plan: PlanBatchDraft,
  now: string,
): TimeRequest | undefined {
  const completions = new Map<TaskId, Task>();
  for (const draft of plan.drafts) {
    if (draft.type !== "task.updated" || draft.set.status !== "done") continue;
    const task = plan.finalSnapshot.tasks.get(draft.taskId);
    if (task?.status === "done" && !task.deletedAt) completions.set(task.id, task);
  }
  if (!completions.size) return;
  const { reported, remaining } = taskTimingSummary(folded.tasks.values());
  const missing = [...completions.values()]
    .slice(0, remaining)
    .filter((task) => task.actualMinutes == null);
  if (!missing.length) return;
  const entries = [...folded.dayEntries.values()];
  const intervals = [...folded.workIntervals.values()];
  return {
    reported,
    tasks: missing.map((task) => ({
      task,
      updatedAt: folded.tasks.get(task.id)?.updatedAt,
      trackedSeconds: deriveTaskTime(task.id, entries, intervals, now).actualSeconds,
    })),
  };
}

/** Recheck identities under the writer lock. A cancelled or stale form never saves a partial batch. */
export function attachTimes(
  folded: FoldedEntities,
  commands: readonly BatchCommand[],
  reports: readonly TimeReport[],
): readonly BatchCommand[] {
  if (!reports.length) return commands;
  const pending = new Map(reports.map((report) => [report.taskId, report]));
  for (const report of reports) {
    if (folded.tasks.get(report.taskId)?.updatedAt !== report.updatedAt)
      throw new Error("A task changed while you were reporting time. Review it and try again.");
    if (!Number.isFinite(report.minutes) || report.minutes <= 0)
      throw new Error("Enter the actual time in minutes.");
  }
  const result: BatchCommand[] = [];
  for (const command of commands) {
    if (command.type === "task.update" && command.input.status === "done") {
      const report = pending.get(command.input.taskId);
      if (report) {
        result.push({ ...command, input: { ...command.input, actualMinutes: report.minutes } });
        pending.delete(report.taskId);
        continue;
      }
    }
    if (command.type === "player.finish") {
      const taskId = folded.dayEntries.get(command.entryId)?.taskId;
      const report = taskId && pending.get(taskId);
      if (report) {
        result.push({ ...command, actualMinutes: report.minutes });
        pending.delete(report.taskId);
        continue;
      }
    }
    result.push(command);
  }
  if (pending.size) throw new Error("The tasks to complete changed. Review them and try again.");
  return result;
}
