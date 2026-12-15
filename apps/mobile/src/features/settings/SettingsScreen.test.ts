// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";

import { SettingsScreen } from "./SettingsScreen";

const harness = vi.hoisted(() => ({
  ping: vi.fn(),
  usageGet: vi.fn(),
  read: vi.fn(),
  write: vi.fn(),
  workspacePreference: vi.fn(),
}));
vi.mock("../auth/workspaceKey", () => ({ storeWorkspaceKey: vi.fn() }));
vi.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
vi.mock("@clerk/expo", () => ({}));
vi.mock("react-native", () => vi.importActual<typeof import("react-native")>("react-native-web"));
vi.mock("expo-router", () => ({ Link: () => null }));
vi.mock("../../state/atoms", () => ({
  useAppStore: () => ({ state: { accountId: null, ready: true, folded: { stackPreferences: new Map() } } }),
}));
vi.mock("../../sync/engine", () => ({
  getSyncEngine: () => ({ ping: harness.ping, client: { usageGet: harness.usageGet } }),
}));
vi.mock("../../db/database", () => ({ getSyncMeta: harness.read, setSyncMeta: harness.write, workspacePreference: harness.workspacePreference }));
vi.mock("../../ui", () => ({ Screen: "main" }));
vi.mock("./TaskFolderSettings", () => ({ TaskFolderSettings: () => null }));
vi.mock("./ImageStorageSettingsPanel", () => ({ ImageStorageSettingsPanel: () => null }));
vi.mock("./AppearanceSettings", () => ({ AppearanceSettings: () => null }));
vi.mock("./ModelSettingsPanel", () => ({ ModelSettingsPanel: () => null }));
vi.mock("./SkillsSettingsPanel", () => ({ SkillsSettingsPanel: () => null }));
vi.mock("./AccountActions", () => ({ AccountActions: () => null }));

let container: HTMLDivElement;
let root: Root;
beforeEach(async () => {
  vi.resetAllMocks();
  vi.stubEnv("EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY", "");
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  harness.read.mockResolvedValue("true");
  let morningPreference: string | null = null;
  harness.workspacePreference.mockImplementation(async (_account, _key, update) => {
    if (update) morningPreference = update(morningPreference);
    return morningPreference;
  });
  harness.usageGet.mockResolvedValue({ used: 7, limit: 100, resetsAt: "2026-12-16T00:00:00Z" });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root.render(createElement(SettingsScreen)));
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllEnvs();
});
async function press(label: string) {
  const button = Array.from(container.querySelectorAll<HTMLElement>('[role="button"],button')).find(
    (el) => el.textContent === label,
  );
  if (!button) throw Error("Missing " + label);
  await act(async () => button.click());
}

it("replaces stale usage after a failed refresh and retries", async () => {
  expect(container.textContent).toContain("7 / 100 tokens");
  harness.usageGet.mockRejectedValueOnce(Error("Usage unavailable"));
  await press("Refresh usage");
  expect(container.textContent).toContain("Usage unavailable");
  expect(container.textContent).not.toContain("7 / 100 tokens");
  harness.usageGet.mockResolvedValueOnce({ used: 8, limit: 100, resetsAt: "2026-12-16T00:00:00Z" });
  await press("Refresh usage");
  expect(container.textContent).toContain("8 / 100 tokens");
});
it("reports ping failure and displays a successful retry", async () => {
  harness.ping
    .mockRejectedValueOnce(Error("No connection"))
    .mockResolvedValueOnce({ ok: true, now: "12:05" });
  await press("Ping sync server");
  expect(container.textContent).toContain("No connection");
  await press("Ping sync server");
  expect(container.textContent).toContain("ok=true now=12:05");
  expect(container.textContent).not.toContain("No connection");
});
it("loads dictation auto-send and retains the saved value on write failure", async () => {
  const toggle = container.querySelector<HTMLInputElement>(
    'input[aria-label="Auto-send after dictate"]',
  )!;
  expect(toggle.checked).toBe(true);
  harness.write.mockRejectedValueOnce(Error("No space"));
  await act(async () => toggle.click());
  expect(container.textContent).toContain("Could not save the dictation setting");
  expect(toggle.checked).toBe(true);
  await act(async () => toggle.click());
  expect(toggle.checked).toBe(false);
  expect(harness.write).toHaveBeenLastCalledWith("preference.autoSendDictation", "false");
});


it("shows the default time and only saves the morning review toggle on confirmation", async () => {
  const time = container.querySelector<HTMLInputElement>('input[aria-label^="Morning review start time"]')!;
  expect(time.value).toBe("08:00");
  const toggle = container.querySelector<HTMLInputElement>(
    'input[aria-label="Show morning review on Home"]',
  )!;
  await act(async () => toggle.click());
  expect(harness.workspacePreference).toHaveBeenCalledTimes(1);
  harness.workspacePreference.mockRejectedValueOnce(Error("No space"));
  await press("Save morning review settings");
  expect(container.textContent).toContain("Could not save Morning review settings");
  await press("Save morning review settings");
  expect(container.textContent).toContain("Morning review settings saved");
  expect(JSON.parse(await harness.workspacePreference(null, "preference.morningReview"))).toEqual({
    enabled: false,
    time: "08:00",
    completedDates: [],
    futureSide: "right",
  });
});
