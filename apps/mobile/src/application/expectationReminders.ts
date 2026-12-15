import { waitingFor, type FoldedEntities } from "@yatma/core";

import { localReminderTime } from "./localReminderTime";

const pendingLimit = 32;

/** Group simultaneous reminders and reserve room for other features' pending alerts. */
export function expectationTimes(
  { contacts, projects }: Pick<FoldedEntities, "contacts" | "projects">,
  defaultTime: string,
  now: number,
) {
  const times = new Set<number>();
  for (const { entry } of waitingFor(contacts.values())) {
    if (!entry.dueDate || (entry.projectId && projects.get(entry.projectId)?.archivedAt)) continue;
    const day = new Date(entry.dueDate + "T12:00:00");
    const at = localReminderTime(day, entry.reminderTime ?? defaultTime);
    if (at > now) times.add(at);
  }
  return [...times].sort((a, b) => a - b).slice(0, pendingLimit);
}
