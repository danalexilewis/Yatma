// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";

import { SettingsScreen } from "./SettingsScreen";

const harness = vi.hoisted(() => ({
  section: "appearance",
  connected: true,
  gmailConfigured: true,
  ping: vi.fn(),
  usageGet: vi.fn(),
  read: vi.fn(),
  write: vi.fn(),
  workspacePreference: vi.fn(),
}));
vi.mock("../player/PlayerProvider", () => ({
  useStackPlayer: () => ({ runtimeState: { reminder: "off" } }),
}));
vi.mock("../auth/workspaceKey", () => ({ storeWorkspaceKey: vi.fn() }));
vi.mock("@clerk/expo", () => ({}));
vi.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
vi.mock("react-native", async () => ({
  ...(await vi.importActual<typeof import("react-native")>("react-native-web")),
  useWindowDimensions: () => ({ width: 1200, height: 800, fontScale: 1, scale: 1 }),
}));
vi.mock("expo-router", () => ({
  Link: () => null,
  useLocalSearchParams: () => ({ section: harness.section }),
  useRouter: () => ({
    setParams: ({ section }: { section: string }) => {
      harness.section = section;
      root.render(createElement(SettingsScreen));
    },
  }),
}));
vi.mock("../../state/atoms", () => ({
  useAppStore: () => ({
    state: { accountId: null, ready: true, folded: { stackPreferences: new Map() } },
  }),
}));
vi.mock("../../state/syncStatusAtom", () => ({
  useSyncStatus: () => harness.connected ? "connected" : "idle",
}));
vi.mock("../../sync/engine", () => ({
  getSyncEngine: () => ({ ping: harness.ping, client: { usageGet: harness.usageGet } }),
}));
vi.mock("../../db/database", () => ({
  getSyncMeta: harness.read,
  setSyncMeta: harness.write,
  workspacePreference: harness.workspacePreference,
}));
vi.mock("../../ui", () => ({ Screen: "main", ScreenHeader: () => null }));
vi.mock("../gmail/context", () => ({ useGmail: () => ({ configured: harness.gmailConfigured }) }));
vi.mock("../gmail/GmailControls", () => ({ GmailControls: () => "Gmail controls" }));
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
  harness.section = "appearance";
  harness.connected = true;
  harness.gmailConfigured = true;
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
  const button = Array.from(
    container.querySelectorAll<HTMLElement>('[role="button"],button,[role="tab"]'),
  ).find((el) => el.textContent === label);
  if (!button) throw Error("Missing " + label);
  await act(async () => button.click());
}

it("opens just the selected section and keeps usage requests inside AI chat", async () => {
  expect(container.querySelector('[role="tabpanel"]')?.getAttribute("aria-label")).toBe(
    "Appearance",
  );
  expect(harness.usageGet).not.toHaveBeenCalled();
  await press("Gmail");
  expect(container.textContent).toContain("Gmail controls");
  await press("AI chat");
  expect(container.textContent).not.toContain("Gmail controls");
  expect(harness.usageGet).toHaveBeenCalledTimes(1);
  expect(container.querySelector('[role="tab"][aria-selected="true"]')?.textContent).toBe(
    "AI chat",
  );
});

it("replaces stale usage after a failed refresh and retries", async () => {
  await press("AI chat");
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
  await press("Account");
  harness.ping
    .mockRejectedValueOnce(Error("No connection"))
    .mockResolvedValueOnce({ ok: true, now: "12:05" });
  await press("Check sync connection");
  expect(container.textContent).toContain("No connection");
  await press("Check sync connection");
  expect(container.textContent).toContain("Connected · 12:05");
  expect(container.textContent).not.toContain("No connection");
});
it("loads dictation auto-send and retains the saved value on write failure", async () => {
  await press("Dictation");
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
  await press("Morning review");
  const time = container.querySelector<HTMLInputElement>(
    'input[aria-label^="Morning review start time"]',
  )!;
  expect(time.value).toBe("08:00");
  const toggle = container.querySelector<HTMLInputElement>(
    'input[aria-label="Show morning review prompt"]',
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

it("keeps local settings free of unavailable account and server actions", async () => {
  harness.connected = false;
  harness.gmailConfigured = false;
  await press("Account");
  expect(container.textContent).toContain("Local workspace");
  expect(container.textContent).toContain("Dictation");
  expect(container.textContent).not.toMatch(/Check sync connection|Gmail|Cloudflare/);
  await press("AI chat");
  expect(harness.usageGet).not.toHaveBeenCalled();
  expect(container.textContent).not.toContain("Usage today");
});
