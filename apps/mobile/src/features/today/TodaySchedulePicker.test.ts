// @vitest-environment happy-dom
import { DeviceId, TaskId, emptyFolded, type FoldedEntities, type Task } from "@yatma/core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { TodaySchedulePicker } from "./TodaySchedulePicker";

const push = vi.hoisted(() => vi.fn());
const scheduleTask = vi.hoisted(() => vi.fn());
vi.mock("react-native", () => vi.importActual<typeof import("react-native")>("react-native-web"));
vi.mock("../../ui", () => import("../../ui/IconButton"));
vi.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
vi.mock("expo-router", () => ({ useRouter: () => ({ push }) }));
vi.mock("../../state/atoms", () => ({ useAppStore: () => ({ state: { folded } }) }));
vi.mock("../player/PlayerProvider", () => ({
  useStackPlayer: () => ({
    date: "2026-11-11",
    timezone: "Pacific/Auckland",
    daily: { scheduleTask },
  }),
}));

const open: Task = {
  id: TaskId.make("t_AAAAAAA1"),
  title: "Write proposal",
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
const scheduled: Task = {
  ...open,
  id: TaskId.make("t_AAAAAAA2"),
  title: "Ship landing",
  position: "o",
  scheduledDate: "2026-11-11",
};
let folded: FoldedEntities;
let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  scheduleTask.mockResolvedValue(undefined);
  folded = {
    ...emptyFolded(),
    tasks: new Map([
      [open.id, open],
      [scheduled.id, scheduled],
    ]),
  };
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

describe("Today schedule picker", () => {
  it("schedules from Today without navigating", async () => {
    await act(async () => root.render(createElement(TodaySchedulePicker)));
    await press(control(`Schedule ${open.title} for today`));
    expect(scheduleTask).toHaveBeenCalledExactlyOnceWith(
      open.id,
      "2026-11-11",
      "2026-11-11",
      "Pacific/Auckland",
    );
    expect(push).not.toHaveBeenCalled();
  });

  it("leaves the previous date when scheduleTask is rejected", async () => {
    scheduleTask.mockRejectedValueOnce(new Error("Could not update scheduling."));
    await act(async () => root.render(createElement(TodaySchedulePicker)));
    await press(control(`Unschedule ${scheduled.title} from Today`));
    expect(scheduleTask).toHaveBeenCalledExactlyOnceWith(
      scheduled.id,
      null,
      "2026-11-11",
      "Pacific/Auckland",
    );
    expect(folded.tasks.get(scheduled.id)?.scheduledDate).toBe("2026-11-11");
    expect(control(`Unschedule ${scheduled.title} from Today`)).toBeTruthy();
    expect(container.textContent).toContain("Could not update scheduling.");
    expect(push).not.toHaveBeenCalled();
  });
});
