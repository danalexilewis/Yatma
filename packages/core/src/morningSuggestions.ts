import { stackDayId } from "./dailyStack.ts";
import { addCalendarDays } from "./dates.ts";
import type { FoldedEntities } from "./fold.ts";
import type { TaskId } from "./ids.ts";
import { parsePrioritisationMessage } from "./prioritisation.ts";
import { needsReview, type ReviewItem } from "./review.ts";
import { isOpenTask } from "./rules.ts";
import type { Task } from "./schemas.ts";
import { compareTaskPriority } from "./taskCatalog.ts";
import { PERSONAL_THREAD_ID } from "./thread.ts";

const order = { reply: 0, followUp: 1, returned: 2, carryover: 3, capture: 4, priority: 5 };

export type MorningSuggestion = Task & {
  readonly signal: keyof typeof order;
  readonly items: readonly ReviewItem[];
  readonly messages: number;
  readonly latest: number;
};

/** Never interpret a late import of an older message as the answer to a new request. */
function sentAt(item: ReviewItem) {
  return item.gmailInternalDate ? Number(item.gmailInternalDate) : Date.parse(item.receivedAt);
}

function incoming(item: ReviewItem, since: number) {
  return item.source === "gmail" && item.disposition === "pending" && sentAt(item) > since;
}

/** Record the mail already visible when a planned task is returned to suggestions. */
export function latestPendingReply(taskId: TaskId, items: Iterable<ReviewItem>) {
  let latest = 0;
  for (const item of items)
    if (item.taskId === taskId && incoming(item, latest)) latest = sentAt(item);
  return latest;
}

/** A manual reply works offline. A newer linked message takes precedence over the reminder. */
export function hasReply(task: Task, items: Iterable<ReviewItem>) {
  if (!task.replyFollowUp) return false;
  if (task.replyFollowUp.replied) return true;
  for (const item of items)
    if (item.taskId === task.id && incoming(item, task.replyFollowUp.since)) return true;
  return false;
}

export function activeTaskIds(folded: FoldedEntities) {
  const ids = new Set<string>();
  for (const interval of folded.workIntervals.values()) {
    if (interval.endedAt !== null) continue;
    const taskId = folded.dayEntries.get(interval.entryId)?.taskId;
    if (taskId) ids.add(taskId);
  }
  return ids;
}

// Position alone cannot tell us whether a task has ever been ranked.
function lastRanking(folded: FoldedEntities) {
  const messages = folded.chats.get(PERSONAL_THREAD_ID)?.messages ?? [];
  for (let index = messages.length - 1; index >= 0; index--) {
    const message = messages[index]!;
    if (message.role !== "system" || !message.text.includes("```prioritise")) continue;
    const { session } = parsePrioritisationMessage(message.text);
    if (session?.status === "closed" && (session.method === "rank" || session.method === "cards"))
      return new Set(session.items?.map((item) => item.id));
  }
  return new Set<TaskId>();
}

/** One row per open task. Only an existing link can promote external content into the plan. */
export function selectMorningSuggestions(
  folded: FoldedEntities,
  date: string,
): MorningSuggestion[] {
  const since = addCalendarDays(date, -7);
  const active = activeTaskIds(folded);
  const saved = folded.days.get(stackDayId(date, "UTC"))?.suggestionOrder ?? [];
  const returned = new Set(saved.filter((slot) => slot.returned).map((slot) => slot.taskId));
  const ranked = lastRanking(folded);
  const grouped = new Map<TaskId, ReviewItem[]>();
  for (const item of folded.reviewItems.values()) {
    if (!item.taskId) continue;
    const waiting =
      item.disposition === "waiting" &&
      (item.revisitOn || folded.tasks.get(item.taskId)?.replyFollowUp);
    if (!waiting && !needsReview(item, date) && !incoming(item, 0)) continue;
    const items = grouped.get(item.taskId) ?? [];
    items.push(item);
    grouped.set(item.taskId, items);
  }

  const suggestions: MorningSuggestion[] = [];
  for (const task of folded.tasks.values()) {
    if (!isOpenTask(task) || active.has(task.id) || task.scheduledDate === date) continue;
    const items = grouped.get(task.id) ?? [];
    const wait = task.replyFollowUp;
    const waiting = items.filter((item) => item.disposition === "waiting");
    const lastRequest =
      wait?.since ?? waiting.reduce((time, item) => Math.max(time, Date.parse(item.updatedAt)), 0);
    const mail = items.filter((item) => incoming(item, lastRequest));
    let signal: MorningSuggestion["signal"];
    if (mail.length || wait?.replied) signal = "reply";
    else if (wait) {
      if (wait.followUpOn > date) continue;
      signal = "followUp";
    } else if (task.scheduledDate && task.scheduledDate > date) continue;
    else if (waiting.length) {
      if (!waiting.some((item) => needsReview(item, date))) continue;
      signal = "followUp";
    } else if (!task.scheduledDate && returned.has(task.id)) signal = "returned";
    else if (task.scheduledDate && task.scheduledDate >= since) signal = "carryover";
    else if (items.length) signal = "capture";
    else if (
      !task.scheduledDate &&
      (task.priority ||
        task.quadrant === "do" ||
        task.quadrant === "schedule" ||
        ranked.has(task.id))
    )
      signal = "priority";
    else continue;
    const latest = mail.reduce((time, item) => Math.max(time, sentAt(item)), 0);
    suggestions.push({ ...task, signal, items, messages: mail.length, latest });
  }
  suggestions.sort((a, b) => {
    const rank = order[a.signal] - order[b.signal];
    if (rank) return rank;
    if (a.signal === "reply" && a.latest !== b.latest) return b.latest - a.latest;
    if (a.signal === "carryover")
      return (
        b.scheduledDate!.localeCompare(a.scheduledDate!) ||
        (a.position < b.position ? -1 : a.position > b.position ? 1 : a.id.localeCompare(b.id))
      );
    return compareTaskPriority(a, b, date) || a.id.localeCompare(b.id);
  });

  // Preserve the slots of newcomers (especially new replies) in the automatic ranking.
  // Only reorder tasks the user could see when the order was saved.
  if (!saved.length) return suggestions;
  const byId = new Map(suggestions.map((row) => [row.id, row]));
  const manual = new Map<TaskId, MorningSuggestion>();
  for (const slot of saved) {
    const row = byId.get(slot.taskId);
    if (row && row.latest <= slot.latest) manual.set(row.id, row);
  }
  const ordered = [...manual.values()];
  let index = 0;
  return suggestions.map((row) => (manual.has(row.id) ? ordered[index++]! : row));
}
