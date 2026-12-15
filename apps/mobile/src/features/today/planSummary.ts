import type { DayEntry } from "@yatma/core";

/** Total allocations across the pending plan, including time outside the task budget. */
export function planSummary(entries: readonly DayEntry[]): string {
  let tasks = 0;
  let activities = 0;
  let breaks = 0;
  let minutes = 0;
  for (const entry of entries) {
    if (entry.kind === "task") tasks++;
    else if (entry.kind === "break") breaks++;
    else activities++;
    minutes += entry.allocationMinutes;
  }
  const parts = [
    `${tasks} ${tasks === 1 ? "task" : "tasks"}`,
    `${activities} ${activities === 1 ? "activity" : "activities"}`,
  ];
  if (breaks) parts.push(`${breaks} ${breaks === 1 ? "break" : "breaks"}`);
  return [...parts, `${Number(minutes.toFixed(2))} min`].join(" · ");
}
