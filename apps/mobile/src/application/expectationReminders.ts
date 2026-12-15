import { waitingFor, type FoldedEntities } from "@yatma/core";
import { Platform } from "react-native";

import { localReminderTime } from "./localReminderTime";

const prefix = "yatma-expectation-";
const channelId = "expectations";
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

/** Called only after a person explicitly enables alerts in Settings. */
export async function requestExpectationAlerts() {
  if (Platform.OS === "web") return false;
  const notifications = await import("expo-notifications");
  if (Platform.OS === "android") {
    await notifications.setNotificationChannelAsync(channelId, {
      name: "Contact reminders",
      importance: notifications.AndroidImportance.DEFAULT,
    });
  }
  return (await notifications.requestPermissionsAsync()).granted;
}

let pending: Promise<void> = Promise.resolve();

/** Reconcile only our identifiers, in order, across reschedules, Undo and workspace switches. */
export function replaceExpectationAlerts(times: readonly number[]) {
  pending = pending
    .catch(() => {})
    .then(async () => {
      if (Platform.OS === "web") return;
      const notifications = await import("expo-notifications");
      const allowed = times.length && (await notifications.getPermissionsAsync()).granted;
      const missing = new Map((allowed ? times : []).map((at) => [prefix + at, at]));
      for (const request of await notifications.getAllScheduledNotificationsAsync()) {
        if (!request.identifier.startsWith(prefix)) continue;
        if (!missing.delete(request.identifier))
          await notifications.cancelScheduledNotificationAsync(request.identifier);
      }
      for (const [identifier, at] of missing) {
        if (at <= Date.now()) continue;
        await notifications.scheduleNotificationAsync({
          identifier,
          content: {
            title: "A follow-up is due",
            body: "Open Waiting for in Yatma to review your reminders.",
          },
          trigger: {
            type: notifications.SchedulableTriggerInputTypes.DATE,
            date: new Date(at),
            ...(Platform.OS === "android" ? { channelId } : {}),
          },
        });
      }
    });
  return pending;
}
