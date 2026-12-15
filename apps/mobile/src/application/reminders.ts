import { Platform } from "react-native";

import { timerId, channels } from "./notificationAccess";
import type { ReminderPort } from "./stackPlayer";

let currentOwner: symbol | null = null;
let operations: Promise<unknown> = Promise.resolve();

/** Best-effort native reminder; callbacks never complete tasks or advance the queue. */
export function createReminderAdapter(): ReminderPort {
  const owner = Symbol("player-reminders");
  currentOwner = owner;
  async function replaceOwned(reminder: Parameters<ReminderPort["replace"]>[0]) {
    if (currentOwner !== owner) return "off" as const;
    if (Platform.OS === "web") return reminder ? ("unavailable" as const) : ("off" as const);
    const notifications = await import("expo-notifications");
    if (currentOwner !== owner) return "off" as const;
    await notifications.cancelScheduledNotificationAsync(timerId);
    if (!reminder) return "off" as const;
    const permission = await notifications.getPermissionsAsync();
    if (currentOwner !== owner) return "off" as const;
    if (!permission.granted) return "unavailable" as const;
    await notifications.scheduleNotificationAsync({
      identifier: timerId,
      content: {
        title: reminder.isBreak ? "Break time is up" : "Time to check in",
        body: reminder.isBreak
          ? "Ready to get back to your day?"
          : "Your planned time is up. Keep going, add time or take a break.",
      },
      trigger: {
        type: notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(reminder.at),
        ...(Platform.OS === "android" ? { channelId: channels.timeAlerts.id } : {}),
      },
    });
    if (currentOwner !== owner) {
      // The successor's operation is queued behind this one, so cleanup cannot
      // remove its reminder even if scheduling finished after the account switch.
      await notifications.cancelScheduledNotificationAsync(timerId);
      return "off" as const;
    }
    return "scheduled" as const;
  }
  function replace(reminder: Parameters<ReminderPort["replace"]>[0]) {
    const operation = operations.catch(() => {}).then(() => replaceOwned(reminder));
    operations = operation;
    return operation;
  }
  return { replace };
}
