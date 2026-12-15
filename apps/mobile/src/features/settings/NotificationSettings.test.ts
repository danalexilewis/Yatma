// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";

import { NotificationProvider } from "../notifications/NotificationProvider";
import { NotificationSettings } from "./NotificationSettings";

const phone = vi.hoisted(() => ({
  status: "undetermined",
  stored: null as string | null,
  request: vi.fn(),
  appState: new Set<(status: string) => void>(),
  router: { navigate: vi.fn() },
}));
vi.mock("react-native", async () => ({
  ...(await vi.importActual<typeof import("react-native")>("react-native-web")),
  Platform: { OS: "ios" },
  AppState: {
    addEventListener(_event: string, listener: (status: string) => void) {
      phone.appState.add(listener);
      return { remove: () => phone.appState.delete(listener) };
    },
  },
}));
vi.mock("expo-notifications", () => ({
  getPermissionsAsync: async () => ({
    status: phone.status,
    granted: phone.status === "granted",
    canAskAgain: phone.status === "undetermined",
  }),
  requestPermissionsAsync: phone.request,
  getAllScheduledNotificationsAsync: async () => [],
  getLastNotificationResponse: () => null,
  setNotificationHandler: vi.fn(),
  addNotificationResponseReceivedListener: () => ({ remove: vi.fn() }),
}));
vi.mock("expo-router", () => ({ useRouter: () => phone.router, Link: () => null }));
vi.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
vi.mock("../player/PlayerProvider", () => ({
  useStackPlayer: () => ({ runtimeState: { reminder: "off" } }),
}));
vi.mock("../../state/atoms", () => ({
  useAppStore: () => ({
    state: { ready: true, accountId: null, folded: { contacts: new Map(), projects: new Map() } },
  }),
}));
vi.mock("../../db/database", () => ({
  workspacePreference: async (
    _account: null,
    _key: string,
    change?: (raw: string | null) => string,
  ) => {
    if (change) phone.stored = change(phone.stored);
    return phone.stored;
  },
}));

it("keeps reminders off after denial and rechecks access when returning from phone settings", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const container = document.createElement("div");
  const root = createRoot(container);
  function timers() {
    return container.querySelector<HTMLInputElement>('input[aria-label="Focus timers"]')!;
  }
  try {
    await act(async () => {
      root.render(
        createElement(NotificationProvider, { children: createElement(NotificationSettings) }),
      );
    });
    expect(container.querySelectorAll("input:checked")).toHaveLength(0);
    expect(phone.request).not.toHaveBeenCalled();
    phone.request.mockImplementationOnce(async () => {
      phone.status = "denied";
      return { granted: false };
    });
    await act(async () => timers().click());
    expect(container.textContent).toContain("Open phone settings");
    expect(timers().checked).toBe(false);
    expect(phone.stored).toBeNull();
    phone.status = "granted";
    await act(async () => {
      for (const notify of phone.appState) notify("active");
    });
    expect(container.textContent).not.toContain("Open phone settings");
    expect(timers().checked).toBe(false);
    await act(async () => timers().click());
    expect(timers().checked).toBe(true);
    expect(container.querySelectorAll("input:checked")).toHaveLength(1);
    expect(JSON.parse(phone.stored!).timeAlerts).toBe(true);
    await act(async () => timers().click());
    expect(JSON.parse(phone.stored!).timeAlerts).toBeUndefined();
    expect(phone.request).toHaveBeenCalledOnce();
  } finally {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  }
});
