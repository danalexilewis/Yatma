// @vitest-environment happy-dom
import { DeviceId, TaskId, type Task } from "@yatma/core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { TaskCatalogRow } from "./TaskCatalogRow";

const setStatus = vi.hoisted(() => vi.fn());
vi.mock("react-native-gesture-handler/ReanimatedSwipeable", () => ({
  default: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock("../../state/atoms", () => ({ useFoldedState: () => ({ projects: new Map() }) }));
vi.mock("../task/TaskCover", () => ({ TaskCover: () => null }));
vi.mock("expo-crypto", () => ({
  CryptoDigestAlgorithm: { SHA256: "SHA-256" },
  digestStringAsync: vi.fn().mockResolvedValue("test-hash"),
}));
vi.mock("react-native", () => vi.importActual<typeof import("react-native")>("react-native-web"));
vi.mock("../../ui", () => import("../../ui/IconButton"));
vi.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
vi.mock("../task/TaskMetadata", () => ({ TaskMetadata: () => null }));
vi.mock("../task/useTaskInteraction", () => ({
  useTaskInteraction: () => ({
    task,
    pending: false,
    availability: "available" as const,
    error: null,
    setStatus,
  }),
}));

const task: Task = {
  id: TaskId.make("t_AAAAAAA1"),
  title: "Plan the day",
  projectId: null,
  notes: "",
  dueDate: null,
  status: "todo",
  quadrant: null,
  position: "n",
  createdAt: "2026-11-11T00:00:00.000Z",
  updatedAt: "2026-11-11T00:00:00.000Z",
  createdBy: { kind: "user", deviceId: DeviceId.make("test") },
  completedAt: null,
  deletedAt: null,
  lastReason: null,
};
const onToggleSelect = vi.fn();
const onOpen = vi.fn();
const onSchedule = vi.fn();
let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.useRealTimers();
});

function control(label: string) {
  const element = container.querySelector(`[aria-label="${label}"]`);
  if (!element) throw new Error(`Missing control: ${label}`);
  return element;
}
async function press(element: Element) {
  await act(async () => {
    element.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 }));
    await vi.advanceTimersByTimeAsync(100);
  });
  await act(async () => {
    element.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, button: 0 }));
    element.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }));
  });
}

describe("task catalog rows", () => {
  it.each([true, false])("only exposes selection in Select mode (compact %s)", async (compact) => {
    async function render(selecting: boolean) {
      await act(async () =>
        root.render(
          createElement(TaskCatalogRow, {
            compact,
            selecting,
            task,
            selected: false,
            busy: false,
            todayDate: "2026-11-11",
            scheduling: false,
            onToggleSelect,
            onOpen,
            onSchedule,
          }),
        ),
      );
    }
    await render(false);
    expect(container.querySelector('[aria-label="Select Plan the day"]')).toBeNull();
    expect(control(`Complete ${task.title}`)).toBeTruthy();
    await render(true);
    await press(control(`Select ${task.title}`));
    expect(onToggleSelect).toHaveBeenCalledOnce();
    expect(setStatus).not.toHaveBeenCalled();
    expect(onOpen).not.toHaveBeenCalled();
    expect(onSchedule).not.toHaveBeenCalled();
  });

  it("keeps Select and Complete separate, and completing does not change the selection", async () => {
    await act(async () =>
      root.render(
        createElement(TaskCatalogRow, {
          compact: false,
          selecting: true,
          task,
          selected: true,
          busy: false,
          todayDate: "2026-11-11",
          scheduling: false,
          onToggleSelect,
          onOpen,
          onSchedule,
        }),
      ),
    );
    expect(control(`Select ${task.title}`).getAttribute("aria-checked")).toBe("true");
    expect(control(`Complete ${task.title}`)).toBeTruthy();
    await press(control(`Complete ${task.title}`));
    expect(setStatus).toHaveBeenCalledExactlyOnceWith("done");
    expect(onToggleSelect).not.toHaveBeenCalled();
    expect(control(`Select ${task.title}`).getAttribute("aria-checked")).toBe("true");
  });
});
