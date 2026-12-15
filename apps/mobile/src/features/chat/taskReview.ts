import {
  selectThreadTasks,
  selectDayEntries,
  localCalendarDate,
  type FoldedEntities,
  type Task,
} from "@yatma/core";

export type TaskReviewScope = "today" | "backlog";
export type ReviewTaskChange = {
  readonly id: string;
  readonly beforeTitle: string;
  readonly title: string;
  readonly beforeStatus: Task["status"];
  readonly status: Task["status"];
};
export type ReviewReceiptSnapshot = {
  readonly version: 1;
  readonly scope: TaskReviewScope;
  readonly changed: readonly ReviewTaskChange[];
  readonly counts: {
    readonly total: number;
    readonly completed: number;
    readonly reopened: number;
    readonly renamed: number;
  };
};

/** Selects the frozen task set shown on entry to a review activity. */
export function selectReviewTasks(folded: FoldedEntities, scope: TaskReviewScope): readonly Task[] {
  if (scope === "today") {
    const date = localCalendarDate(new Date());
    const day = [...folded.days.values()].find((item) => item.date === date);
    if (!day) return [];
    const seen = new Set<string>();
    return selectDayEntries(folded.dayEntries, day.id)
      .filter((entry) => entry.taskId)
      .flatMap((entry) => {
        const task = folded.tasks.get(entry.taskId!);
        if (!task || task.deletedAt || task.status === "done" || seen.has(task.id)) return [];
        seen.add(task.id);
        return [task];
      });
  }
  return selectThreadTasks(folded);
}

function snapshot(
  scope: TaskReviewScope,
  baseline: readonly Task[],
  tasks: readonly Task[],
): ReviewReceiptSnapshot {
  const before = new Map(baseline.map((task) => [task.id, task]));
  let completed = 0,
    reopened = 0,
    renamed = 0;
  for (const task of tasks) {
    const old = before.get(task.id);
    if (!old) continue;
    if (old.status !== "done" && task.status === "done") completed++;
    if (old.status === "done" && task.status !== "done") reopened++;
    if (old.title !== task.title) renamed++;
  }
  const changed = tasks.flatMap((task) => {
    const old = before.get(task.id);
    if (!old || (old.title === task.title && old.status === task.status)) return [];
    return [
      {
        id: task.id,
        beforeTitle: old.title,
        title: task.title,
        beforeStatus: old.status,
        status: task.status,
      },
    ];
  });
  return {
    version: 1,
    scope,
    changed,
    counts: { total: baseline.length, completed, reopened, renamed },
  };
}

/** Human-readable receipt followed by a versioned JSON snapshot for reliable history rendering. */
export function formatReviewReceipt(
  scope: TaskReviewScope,
  baseline: readonly Task[],
  tasks: readonly Task[],
): string {
  const value = snapshot(scope, baseline, tasks);
  const { completed, reopened, renamed } = value.counts;
  const summary = [
    scope === "today" ? "Today" : "Open backlog",
    `${tasks.length} tasks`,
    completed && `${completed} completed`,
    reopened && `${reopened} reopened`,
    renamed && `${renamed} renamed`,
  ]
    .filter(Boolean)
    .join(" · ");
  return `${summary}\n\n${JSON.stringify(value)}`;
}

/** Returns null for ordinary messages, malformed JSON, and unsupported receipt versions. */
export function parseReviewReceipt(text: string): ReviewReceiptSnapshot | null {
  if (!text.includes("\n\n{")) return null;
  const payload = text.slice(text.indexOf("\n\n") + 2);
  try {
    const value: unknown = JSON.parse(payload);
    if (!value || typeof value !== "object") return null;
    const item = value as Partial<ReviewReceiptSnapshot>;
    if (
      item.version !== 1 ||
      (item.scope !== "today" && item.scope !== "backlog") ||
      !Array.isArray(item.changed)
    )
      return null;
    if (!item.counts || typeof item.counts !== "object") return null;
    const counts = item.counts as ReviewReceiptSnapshot["counts"];
    if (
      ![counts.total, counts.completed, counts.reopened, counts.renamed].every(
        (count) => Number.isInteger(count) && count >= 0,
      )
    )
      return null;
    if (!item.changed.every(isChange)) return null;
    const changes = item.changed as readonly ReviewTaskChange[];
    const actual = {
      completed: changes.filter(
        (change) => change.beforeStatus !== "done" && change.status === "done",
      ).length,
      reopened: changes.filter(
        (change) => change.beforeStatus === "done" && change.status !== "done",
      ).length,
      renamed: changes.filter((change) => change.beforeTitle !== change.title).length,
    };
    if (
      actual.completed !== counts.completed ||
      actual.reopened !== counts.reopened ||
      actual.renamed !== counts.renamed
    )
      return null;
    return item as ReviewReceiptSnapshot;
  } catch {
    return null;
  }
}

function isChange(value: unknown): value is ReviewTaskChange {
  if (!value || typeof value !== "object") return false;
  const task = value as Partial<ReviewTaskChange>;
  const statuses = ["todo", "in_progress", "done"];
  return (
    typeof task.id === "string" &&
    typeof task.title === "string" &&
    typeof task.beforeTitle === "string" &&
    statuses.includes(task.status ?? "") &&
    statuses.includes(task.beforeStatus ?? "")
  );
}
