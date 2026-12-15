import type { Event, FoldedEntities } from "@yatma/core";

import type { ChangeSummary } from "./ChangeCard";

/** Summarize the committed events and reasons for an agent batch. */
export function summarizeChangeEvents(
  events: readonly Event[],
  fallbackRows: ReadonlyArray<{ readonly label: string }> = [],
  workspace?: Pick<FoldedEntities, "tasks" | "projects" | "contacts">,
): ChangeSummary {
  let added = 0;
  let completed = 0;
  let moved = 0;
  let updated = 0;
  const rows: Array<{ readonly label: string }> = [...fallbackRows];

  for (const event of events) {
    if (event.type === "contact.changed") {
      const change = event.change;
      const person = workspace?.contacts.get(event.contactId);
      if (change.kind === "create") {
        added += 1;
        rows.push({ label: "+ contact " + change.name });
      } else if ("entry" in change && change.entry.kind === "expectation") {
        if (change.kind === "addEntry") added += 1;
        else updated += 1;
        const when = [change.entry.dueDate, change.entry.reminderTime].filter(Boolean).join(" ");
        rows.push({
          label: [person?.name, "Waiting for " + change.entry.text, when]
            .filter(Boolean)
            .join(" · "),
        });
      } else if (change.kind === "fulfill" && change.fulfilled) {
        completed += 1;
        const entry = person?.entries.find((item) => item.id === change.entryId);
        rows.push({
          label: "✓ " + (entry ? person?.name + " · " + entry.text : "Expectation received"),
        });
      } else if (change.kind === "project") {
        updated += 1;
        const title = workspace?.projects.get(change.projectId)?.title;
        rows.push({ label: (person?.name ?? "Contact") + " linked to " + (title ?? "project") });
      }
      continue;
    }
    if (event.type === "task.created") {
      added += 1;
      rows.push({ label: `+ ${event.title}` });
      continue;
    }
    if (event.type === "task.updated") {
      const title = event.set.title ?? workspace?.tasks.get(event.taskId)?.title ?? event.taskId;
      if (event.set.status === "done") {
        completed += 1;
        rows.push({ label: `✓ ${title}` });
      } else if (
        event.set.position !== undefined ||
        event.set.projectId !== undefined ||
        event.set.scheduledDate !== undefined
      ) {
        moved += 1;
        const { projectId, scheduledDate } = event.set;
        const destination =
          projectId === null
            ? "Unassigned"
            : projectId && workspace?.projects.get(projectId)?.title;
        const day = scheduledDate === null ? "Unscheduled" : scheduledDate;
        rows.push({ label: ["↕ " + title, destination, day].filter(Boolean).join(" · ") });
      } else {
        updated += 1;
        rows.push({ label: `~ ${title}` });
      }
      continue;
    }
    if (event.type === "project.updated") {
      updated += 1;
      rows.push({
        label: `~ project ${workspace?.projects.get(event.projectId)?.title ?? event.projectId}`,
      });
      continue;
    }
    if (
      event.type === "dayEntry.created" ||
      event.type === "dayEntry.updated" ||
      event.type === "stackPreferences.updated"
    ) {
      updated += 1;
      rows.push({
        label:
          event.type === "dayEntry.created"
            ? `Added to day: ${event.entry.title}`
            : "Daily plan updated",
      });
      continue;
    }
    if (event.type === "project.created") {
      added += 1;
      rows.push({ label: `+ project ${event.title}` });
      continue;
    }
    if (event.type === "page.created" || event.type === "page.updated") {
      updated += 1;
      rows.push({
        label: event.type === "page.created" ? `page ${event.title}` : `page ${event.pageId}`,
      });
      continue;
    }
    if (event.type === "chat.updated") {
      updated += 1;
      rows.push({ label: "Handbook / chat updated" });
      continue;
    }
    if (event.type === "skill.saved") {
      updated += 1;
      rows.push({ label: `Saved skill ${event.name}` });
      continue;
    }
    if (event.type === "skill.removed") {
      updated += 1;
      rows.push({ label: `Removed skill ${event.prev.name}` });
    }
  }

  return { added, completed, moved, updated, rows };
}
