import { localCalendarDate, type FoldedEntities } from "@yatma/core";
import { Platform } from "react-native";

import { expectationTimes } from "./expectationReminders";
import { localReminderTime } from "./localReminderTime";
import type { Preference } from "./morningReviewPreference";
import { channels, reminderDestination, timerId } from "./notificationAccess";

type Kind = "expectation" | "review" | "digest";
type Reminder = { at: number; kind: Kind };

const messages = {
  expectation: { title: "A follow-up is due", body: "Open Waiting for to see what’s outstanding." },
  review: { title: "Morning review", body: "Which tasks will fit in your day?" },
  digest: {
    title: "Morning review",
    body: "You have follow-ups due. Review them as you plan your day.",
  },
};

/** Queue two weeks of local dates. A shared morning and contact time gets a single Today alert. */
export function calendarReminders(
  folded: Pick<FoldedEntities, "contacts" | "projects">,
  preference: Pick<Preference, "expectationAlerts" | "reviewAlerts" | "time" | "completedDates">,
  now: number,
): Reminder[] {
  const times = new Map<number, Kind>();
  if (preference.expectationAlerts) {
    for (const at of expectationTimes(folded, preference.time, now)) times.set(at, "expectation");
  }
  if (preference.reviewAlerts) {
    const day = new Date(now);
    day.setHours(12, 0, 0, 0);
    for (let i = 0; i < 14; i++, day.setDate(day.getDate() + 1)) {
      const at = localReminderTime(day, preference.time);
      if (at <= now || preference.completedDates.includes(localCalendarDate(day))) continue;
      times.set(at, times.has(at) ? "digest" : "review");
    }
  }
  return Array.from(times, ([at, kind]) => ({ at, kind })).sort((a, b) => a.at - b.at);
}

let pending: Promise<unknown> = Promise.resolve();
let revision = 0;

/** Serialize edits, Undo and account switches. Leave the player and other schedules alone. */
export function replaceCalendarReminders(reminders: readonly Reminder[]) {
  const current = ++revision;
  const operation = pending
    .catch(() => {})
    .then(async () => {
      if (Platform.OS === "web" || current !== revision) return;
      const notifications = await import("expo-notifications");
      const permission = await notifications.getPermissionsAsync();
      const missing = new Map(
        (permission.granted ? reminders : []).map((item) => [
          `yatma-${item.kind}-${item.at}`,
          item,
        ]),
      );
      for (const { identifier } of await notifications.getAllScheduledNotificationsAsync()) {
        if (identifier === timerId || !reminderDestination(identifier)) continue;
        if (!missing.delete(identifier))
          await notifications.cancelScheduledNotificationAsync(identifier);
      }
      for (const [identifier, { at, kind }] of missing) {
        if (current !== revision) return;
        if (at <= Date.now()) continue;
        const channelId =
          kind === "expectation" ? channels.expectationAlerts.id : channels.reviewAlerts.id;
        await notifications.scheduleNotificationAsync({
          identifier,
          content: messages[kind],
          trigger: {
            type: notifications.SchedulableTriggerInputTypes.DATE,
            date: new Date(at),
            ...(Platform.OS === "android" ? { channelId } : {}),
          },
        });
      }
      return permission;
    });
  pending = operation;
  return operation;
}
