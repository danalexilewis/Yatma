import {
  activeTaskIds,
  addCalendarDays,
  isOpenTask,
  type BatchCommand,
  type FoldedEntities,
  type Task,
} from "@yatma/core";

export type ReplyChoice = 7 | 14 | "received" | "clear";

/** Waiting takes the task off the plan and acknowledges the messages just dealt with. */
export function planReplyFollowUp(
  snapshot: FoldedEntities,
  displayed: Task,
  choice: ReplyChoice,
  today: string,
  now: number,
): BatchCommand[] {
  const task = snapshot.tasks.get(displayed.id);
  if (!task || !isOpenTask(task) || task.updatedAt !== displayed.updatedAt)
    throw new Error("This task changed. Check its details and try again.");
  if (activeTaskIds(snapshot).has(task.id))
    throw new Error("Pause the task in Today before waiting for a reply.");
  if (choice === "received" && !task.replyFollowUp)
    throw new Error("This task is no longer waiting for a reply.");

  const replyFollowUp =
    choice === "clear"
      ? null
      : choice === "received"
        ? { ...task.replyFollowUp!, replied: true }
        : { since: now, followUpOn: addCalendarDays(today, choice) };
  const commands: BatchCommand[] = [
    { type: "task.update", input: { taskId: task.id, replyFollowUp } },
  ];
  if (typeof choice === "number") {
    for (const item of snapshot.reviewItems.values()) {
      if (
        item.taskId !== task.id ||
        item.disposition !== "pending" ||
        Date.parse(item.receivedAt) > now
      )
        continue;
      commands.push({
        type: "review.decide",
        input: {
          id: item.id,
          expectedUpdatedAt: item.updatedAt,
          disposition: "waiting",
          reason: "Waiting for a reply",
          revisitOn: null,
        },
      });
    }
  }
  return commands;
}
