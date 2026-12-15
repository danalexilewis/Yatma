// @vitest-environment happy-dom
import {
  DeviceId,
  TaskId,
  type ClosedPrioritisationSession,
  type OpenPrioritisationSession,
  type Task,
} from "@yatma/core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { ReviewReceipt } from "./TaskReviewPanel";
import { formatReviewReceipt } from "./taskReview";
import { PrioritisationCard } from "./PrioritisationCard";

vi.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
vi.mock("react-native", () => vi.importActual<typeof import("react-native")>("react-native-web"));
vi.mock("../../application/prioritisationSession", () => ({
  approveAndStartPrioritisation: vi.fn(),
}));
vi.mock("../../state/atoms", () => ({
  useAppStore: () => ({ state: { folded: { tasks: new Map(), projects: new Map() } } }),
}));
vi.mock("../../theme/theme", () => ({
  useTheme: () => ({
    colors: {
      ink: "#eeeeee",
      muted: "#aaaaaa",
      surface: "#111111",
      line: "#333333",
      wash: "#222222",
      pine: "#44aa77",
      pineSoft: "#225533",
      onPine: "#ffffff",
      danger: "#ff5555",
    },
    type: { row: 16, meta: 12 },
  }),
  quadrantColor: () => "#77aa77",
}));
vi.mock("../task/TaskMetadata", () => ({ TaskMetadata: () => null }));
vi.mock("../task/TaskCover", () => ({
  TaskCover: ({ task }: { task: { imageUrl?: string } }) =>
    createElement("img", { src: task.imageUrl }),
}));

function task(id: string, title: string, position: string): Task {
  return {
    id: TaskId.make(id),
    projectId: null,
    title,
    notes: "",
    status: "todo",
    quadrant: null,
    priority: null,
    position,
    dueDate: null,
    createdAt: "2026-12-15T00:00:00.000Z",
    updatedAt: "2026-12-15T00:00:00.000Z",
    completedAt: null,
    deletedAt: null,
    lastReason: null,
    createdBy: { kind: "user", deviceId: DeviceId.make("device_123") },
  };
}

function openSession(
  method: OpenPrioritisationSession["method"],
  tasks: readonly Task[],
): OpenPrioritisationSession {
  return {
    v: 1,
    status: "open",
    method,
    tasks: tasks.map((entry) => ({
      id: entry.id,
      baseline:
        method === "eisenhower"
          ? entry.quadrant
          : method === "importance"
            ? (entry.priority ?? null)
            : entry.position,
    })),
    ...(method === "cards"
      ? {
          ranked: tasks.length ? [tasks[0]!.id] : [],
          pending: tasks.slice(1).map((entry) => entry.id),
          lo: 0,
          hi: tasks.length ? 1 : 0,
        }
      : {}),
  };
}

async function click(label: string) {
  const control = Array.from(container.querySelectorAll<HTMLElement>("button,[role=button]")).find(
    (node) => node.getAttribute("aria-label") === label || node.textContent?.trim() === label,
  );
  if (!control) throw new Error(`Missing control: ${label}`);
  await act(async () => control.click());
}
let root: Root;
let container: HTMLDivElement;
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

describe("staged activity boards", () => {
  it("stages matrix placement and exposes every quadrant as a tap target", async () => {
    const taskA = task("t_AAAAAAA1", "Write notes", "a");
    const session = openSession("eisenhower", [taskA]);
    const onChange = vi.fn();
    await act(async () =>
      root.render(
        createElement(PrioritisationCard, {
          session,
          messageId: "m1",
          activity: { tasks: [taskA], session, onChange, paneWidth: 390 },
        }),
      ),
    );
    await click("Place Write notes in Urgent & important");
    expect(onChange).toHaveBeenCalledOnce();
    expect(onChange.mock.calls[0]?.[0][0]?.quadrant).toBe("do");
    expect(onChange.mock.calls[0]?.[1]).toBe(session);
  });

  it("applies a completed card insertion to the local desired task order", async () => {
    const first = task("t_AAAAAAA1", "First", "a");
    const second = task("t_AAAAAAA2", "Second", "b");
    const session = openSession("cards", [first, second]);
    const onChange = vi.fn();
    await act(async () =>
      root.render(
        createElement(PrioritisationCard, {
          session,
          messageId: "m1",
          activity: { tasks: [first, second], session, onChange, paneWidth: 390 },
        }),
      ),
    );
    await click("More important: Second");
    expect(onChange.mock.calls[0]?.[0].map((entry: Task) => entry.id)).toEqual([
      second.id,
      first.id,
    ]);
    expect(onChange.mock.calls[0]?.[1].ranked).toEqual([second.id, first.id]);
  });

  it("reorders the rank subset through the explicit button alternative", async () => {
    const first = task("t_AAAAAAA1", "First", "a");
    const second = task("t_AAAAAAA2", "Second", "b");
    const third = task("t_AAAAAAA3", "Third", "c");
    const session = openSession("rank", [first, second, third]);
    const onChange = vi.fn();
    await act(async () =>
      root.render(
        createElement(PrioritisationCard, {
          session,
          messageId: "m1",
          activity: { tasks: [first, second, third], session, onChange, paneWidth: 744 },
        }),
      ),
    );
    await click("Move Third up");
    expect(onChange.mock.calls[0]?.[0].map((entry: Task) => entry.id)).toEqual([
      first.id,
      third.id,
      second.id,
    ]);
  });

  it("uses an explicit None choice to clear an importance value", async () => {
    const high = { ...task("t_AAAAAAA1", "First", "a"), priority: "high" as const };
    const session = openSession("importance", [high]);
    const onChange = vi.fn();
    await act(async () =>
      root.render(
        createElement(PrioritisationCard, {
          session,
          messageId: "m1",
          activity: { tasks: [high], session, onChange, paneWidth: 390 },
        }),
      ),
    );
    await click("None");
    expect(onChange.mock.calls[0]?.[0][0]?.priority).toBeNull();
  });
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("closed prioritisation visuals", () => {
  it("counts a renamed and completed task once and shows both edits only in the dialog", async () => {
    const original = task("t_AAAAAAA1", "Draft", "a");
    const text = formatReviewReceipt(
      "today",
      [original],
      [{ ...original, title: "Final", status: "done" }],
    );
    await act(async () => root.render(createElement(ReviewReceipt, { text })));
    expect(container.textContent).toContain("1 reviewed · 1 changed");
    expect(container.textContent).not.toContain("Task list");
    await click("Today summary, 1 reviewed · 1 changed");
    expect(container.textContent).toContain("1Changed");
    expect(container.textContent).not.toContain("Final");
    await click("Task list for Today");
    expect(document.body.textContent).toContain("Renamed from “Draft”");
    expect(document.body.textContent).toContain("To do → Done");
    await act(async () =>
      document.body.querySelector<HTMLButtonElement>('[aria-label="Close task list"]')!.click(),
    );
    expect(document.body.textContent).not.toContain("Final");
    await click("Today summary, 1 reviewed · 1 changed");
    expect(container.textContent).not.toContain("Task list");
  });

  it.each(["eisenhower", "importance", "rank", "cards"] as const)(
    "renders %s as themed snapshot cards even when the live task is gone",
    async (method) => {
      const session: ClosedPrioritisationSession = {
        v: 1,
        status: "closed",
        method,
        changed: 1,
        items: [
          {
            id: TaskId.make("t_AAAAAAA1"),
            title: "Original title",
            value: method === "eisenhower" ? "do" : method === "importance" ? "high" : "a",
            imageUrl: "https://example.com/frozen.png",
          },
        ],
      };
      await act(async () =>
        root.render(createElement(PrioritisationCard, { session, messageId: "message-one" })),
      );
      expect(container.textContent).not.toContain("Original title");
      const name = {
        cards: "Card pick",
        rank: "Rank",
        eisenhower: "Eisenhower",
        importance: "Importance",
      }[method];
      const change = method === "rank" || method === "cards" ? "reordered" : "changed";
      await click(`${name} summary, 1 task · 1 ${change}`);
      expect(container.textContent).not.toContain("Original title");
      await click(`Task list for ${name}`);
      expect(document.body.textContent).toContain("Original title");
      expect(document.body.querySelector("img")?.src).toBe("https://example.com/frozen.png");
      const title = Array.from(document.body.querySelectorAll<HTMLElement>("div")).find(
        (node) =>
          node.childElementCount === 0 &&
          (node.textContent === "Original title" || node.textContent === "1. Original title"),
      );
      expect(title).toBeDefined();
      expect(getComputedStyle(title!).color).toContain("238, 238, 238");
    },
  );
});
