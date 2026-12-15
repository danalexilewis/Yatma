import type { NotificationResponse } from "expo-notifications";
import { Platform } from "react-native";

import type { AlertKey } from "./morningReviewPreference";

export const timerId = "yatma-work-allowance";
export const channels = {
  timeAlerts: { id: "default", name: "Focus timers" },
  expectationAlerts: { id: "expectations", name: "Contact reminders" },
  reviewAlerts: { id: "morning-review", name: "Morning review" },
} as const;

/** Only an explicit switch-on may open the permission dialog. */
export async function requestAlerts(key: AlertKey) {
  if (Platform.OS === "web") return false;
  const notifications = await import("expo-notifications");
  if (Platform.OS === "android") {
    const { id, name } = channels[key];
    await notifications.setNotificationChannelAsync(id, {
      name,
      importance: notifications.AndroidImportance.DEFAULT,
    });
  }
  const permission = await notifications.getPermissionsAsync();
  if (permission.granted || !permission.canAskAgain) return permission.granted;
  return (
    await notifications.requestPermissionsAsync({
      ios: { allowAlert: true, allowBadge: false, allowSound: false },
    })
  ).granted;
}

/** Notification taps navigate only to known surfaces in the current workspace. */
export function reminderDestination(id: string) {
  if (id === timerId) return "/focus";
  if (/^yatma-expectation-\d+$/.test(id)) return "/contacts?view=waiting";
  if (/^yatma-(review|digest)-\d+$/.test(id)) return "/today";
  return null;
}

type Destination = NonNullable<ReturnType<typeof reminderDestination>>;

/** Consume a cold launch and live taps once, without following arbitrary payload URLs. */
export function listenForReminders(
  notifications: typeof import("expo-notifications"),
  open: (route: Destination) => void,
) {
  let handled: string | undefined;
  function respond(response: NotificationResponse) {
    if (response.actionIdentifier !== notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const { request, date } = response.notification;
    const destination = reminderDestination(request.identifier);
    const key = request.identifier + ":" + date;
    if (!destination || handled === key) return;
    handled = key;
    open(destination);
    notifications.clearLastNotificationResponse();
  }
  const listener = notifications.addNotificationResponseReceivedListener(respond);
  function stop() {
    listener.remove();
    notifications.setNotificationHandler(null);
  }
  try {
    notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
    });
    const initial = notifications.getLastNotificationResponse();
    if (initial) respond(initial);
    return stop;
  } catch (error) {
    stop();
    throw error;
  }
}
