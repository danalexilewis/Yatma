import type { Task } from "./schemas.ts";

export const TRAINING_TASKS = 100;

/** Count each completed task once. Compare only tasks with both a forecast and a report. */
export function taskTimingSummary(tasks: Iterable<Task>) {
  let reported = 0;
  let totalMinutes = 0;
  let paired = 0;
  let estimatedMinutes = 0;
  let actualMinutes = 0;
  for (const task of tasks) {
    if (task.deletedAt || task.status !== "done" || task.actualMinutes == null) continue;
    reported++;
    totalMinutes += task.actualMinutes;
    if (task.estimateMinutes == null) continue;
    paired++;
    estimatedMinutes += task.estimateMinutes;
    actualMinutes += task.actualMinutes;
  }
  return {
    reported,
    totalMinutes,
    remaining: Math.max(0, TRAINING_TASKS - reported),
    paired,
    estimatedMinutes,
    actualMinutes,
  };
}
