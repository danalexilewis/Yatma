// @vitest-environment happy-dom
import { TaskId, type ClosedPrioritisationSession } from "@yatma/core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { PrioritisationCard } from "./PrioritisationCard";

vi.mock("react-native", () => vi.importActual<typeof import("react-native")>("react-native-web"));
vi.mock("../../application/prioritisationSession", () => ({}));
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
    },
    type: { row: 16, meta: 12 },
  }),
  quadrantColor: () => "#77aa77",
}));
vi.mock("../task/TaskCover", () => ({
  TaskCover: ({ task }: { task: { imageUrl?: string } }) =>
    createElement("img", { src: task.imageUrl }),
}));
let root: Root;
let container: HTMLDivElement;
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("closed prioritisation visuals", () => {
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
      expect(container.textContent).toContain("Original title");
      expect(container.querySelector("img")?.src).toBe("https://example.com/frozen.png");
      const title = Array.from(container.querySelectorAll<HTMLElement>("div")).find(
        (node) =>
          node.childElementCount === 0 &&
          (node.textContent === "Original title" || node.textContent === "1. Original title"),
      );
      expect(title).toBeDefined();
      expect(getComputedStyle(title!).color).toContain("238, 238, 238");
    },
  );
});
