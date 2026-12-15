import type { NotificationResponse } from "expo-notifications";
import { expect, it, vi } from "vite-plus/test";

import { listenForReminders, requestAlerts, timerId } from "./notificationAccess";

const device = vi.hoisted(() => ({
  channel: vi.fn(),
  permission: vi.fn(),
  request: vi.fn(),
}));
vi.mock("react-native", () => ({ Platform: { OS: "android" } }));
vi.mock("expo-notifications", () => ({
  AndroidImportance: { DEFAULT: 3 },
  setNotificationChannelAsync: device.channel,
  getPermissionsAsync: device.permission,
  requestPermissionsAsync: device.request,
}));

it("creates the selected Android channel before requesting access and respects a permanent denial", async () => {
  device.permission.mockResolvedValueOnce({ granted: false, canAskAgain: true });
  device.request.mockResolvedValueOnce({ granted: false });
  expect(await requestAlerts("reviewAlerts")).toBe(false);
  expect(device.channel).toHaveBeenCalledWith("morning-review", {
    name: "Morning review",
    importance: 3,
  });
  expect(device.channel).toHaveBeenCalledBefore(device.request);
  device.permission.mockResolvedValueOnce({ granted: false, canAskAgain: false });
  expect(await requestAlerts("timeAlerts")).toBe(false);
  expect(device.request).toHaveBeenCalledOnce();
});

it("opens a launch tap once and routes only known reminder taps while running", () => {
  function tap(identifier: string, date = 1) {
    return {
      actionIdentifier: "open",
      notification: { date, request: { identifier } },
    } as NotificationResponse;
  }
  const launch = tap("yatma-review-1");
  const remove = vi.fn();
  const clear = vi.fn();
  let respond!: (response: NotificationResponse) => void;
  const notifications = {
    DEFAULT_ACTION_IDENTIFIER: "open",
    getLastNotificationResponse: () => launch,
    clearLastNotificationResponse: clear,
    addNotificationResponseReceivedListener(listener: typeof respond) {
      respond = listener;
      return { remove };
    },
    setNotificationHandler: vi.fn(),
  };
  const open = vi.fn();
  const stop = listenForReminders(
    notifications as unknown as typeof import("expo-notifications"),
    open,
  );
  respond(launch);
  respond(tap("unknown"));
  respond({ ...tap(timerId), actionIdentifier: "dismiss" });
  respond(tap("yatma-expectation-2"));
  respond(tap("yatma-digest-3"));
  respond(tap(timerId, 4));
  respond(tap(timerId, 5));
  expect(open.mock.calls).toEqual([
    ["/today"],
    ["/contacts?view=waiting"],
    ["/today"],
    ["/focus"],
    ["/focus"],
  ]);
  expect(clear).toHaveBeenCalledTimes(5);
  stop();
  expect(remove).toHaveBeenCalledOnce();
  expect(notifications.setNotificationHandler).toHaveBeenLastCalledWith(null);
});
