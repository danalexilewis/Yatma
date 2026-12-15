// @vitest-environment happy-dom
import { act, createElement } from "react";
import type { ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { PageScreen } from "./PageScreen";

const harness = vi.hoisted(() => ({
  pageId: "page-one",
  page: {
    id: "page-one",
    projectId: "project-one",
    kind: "page",
    title: "Notes",
    body: "- First\n- Second",
    pinned: false,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    deletedAt: null,
    lastReason: null,
  },
  events: [] as Array<Record<string, unknown>>,
  execute: vi.fn(),
  dismissTo: vi.fn(),
}));

vi.mock("react-native", () => vi.importActual<typeof import("react-native")>("react-native-web"));
vi.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ id: harness.pageId }),
  useRouter: () => ({ dismissTo: harness.dismissTo }),
}));
vi.mock("../../state/atoms", () => ({
  useAppStore: () => ({ executeLocalCommands: harness.execute }),
  useFoldedState: () => ({
    events: harness.events,
    pages: new Map([[harness.page.id, harness.page]]),
  }),
}));
vi.mock("../../state/selectors", () => ({
  selectPage: () => (harness.pageId ? harness.page : undefined),
}));
vi.mock("../../theme/theme", () => ({
  useTheme: () => ({
    colors: {
      muted: "#666",
      ink: "#111",
      line: "#ddd",
      pine: "#080",
      pineSoft: "#efe",
      onPine: "#fff",
    },
    type: { meta: 12, row: 16 },
    space: { screenX: 16 },
  }),
}));
vi.mock("../../ui", () => ({
  Screen: (props: { children?: ReactNode }) => createElement("main", null, props.children),
  Row: (props: { title: string; subtitle: string }) =>
    createElement("div", null, props.title, props.subtitle),
}));

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  vi.resetAllMocks();
  harness.pageId = "page-one";
  harness.page = {
    id: "page-one",
    projectId: "project-one",
    kind: "page",
    title: "Notes",
    body: "- First\n- Second",
    pinned: false,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    deletedAt: null,
    lastReason: null,
  };
  harness.events = [];
  harness.execute.mockImplementation(
    async (commands: Array<{ type: string; input?: Record<string, unknown> }>) => {
      const update = commands[0]?.input;
      if (update) harness.page = { ...harness.page, ...update } as typeof harness.page;
    },
  );
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

async function render() {
  await act(async () => root.render(createElement(PageScreen)));
}

function button(label: string) {
  return Array.from(container.querySelectorAll<HTMLElement>("*")).find(
    (item) =>
      item.textContent === label &&
      item.children.length === 1 &&
      item.firstElementChild?.textContent === label,
  )!;
}

describe("PageScreen", () => {
  it("renders every adjacent Markdown list line", async () => {
    await render();
    expect(container.textContent).toContain("First");
    expect(container.textContent).toContain("Second");
  });

  it("preserves paragraphs and mixed block types separated by blank lines", async () => {
    harness.page = {
      ...harness.page,
      body: "# Heading\nIntro paragraph\ncontinued\n\n- First item\nordinary trailing text\n- Second item\n\n> Quoted first\n> Quoted second\n\nClosing paragraph",
    };
    await render();
    expect(container.textContent).toContain("Intro paragraph\ncontinued");
    expect(container.textContent).toContain("First item");
    expect(container.textContent).toContain("Second item");
    expect(container.textContent).toContain("Quoted first\nQuoted second");
    expect(container.textContent).toContain("Closing paragraph");
  });

  it("shows a missing page state", async () => {
    harness.pageId = "";
    await render();
    expect(container.textContent).toContain("Page not found");
  });

  it("cancels edits without writing, then saves trimmed title and body", async () => {
    await render();
    await act(async () => button("Edit").click());
    const title = container.querySelector<HTMLInputElement>("input[aria-label='Page title']")!;
    const body = container.querySelector<HTMLTextAreaElement>(
      "textarea[aria-label='Page content in markdown']",
    )!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
        title,
        "  Updated  ",
      );
      title.dispatchEvent(new Event("input", { bubbles: true }));
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(
        body,
        "New body",
      );
      body.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => button("Cancel").click());
    expect(harness.execute).not.toHaveBeenCalled();
    await act(async () => button("Edit").click());
    const savedTitle = container.querySelector<HTMLInputElement>("input[aria-label='Page title']")!;
    const savedBody = container.querySelector<HTMLTextAreaElement>(
      "textarea[aria-label='Page content in markdown']",
    )!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
        savedTitle,
        "  Updated  ",
      );
      savedTitle.dispatchEvent(new Event("input", { bubbles: true }));
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(
        savedBody,
        "New body",
      );
      savedBody.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => button("Save").click());
    expect(harness.execute).toHaveBeenCalledWith([
      {
        type: "page.update",
        input: { pageId: "page-one", title: "Updated", body: "New body", reason: "Edited page" },
      },
    ]);
  });

  it("rejects a blank title and keeps the editor open", async () => {
    await render();
    await act(async () => button("Edit").click());
    const title = container.querySelector<HTMLInputElement>("input[aria-label='Page title']")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(title, "   ");
      title.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => button("Save").click());
    expect(container.textContent).toContain("Enter a title before saving.");
    expect(harness.execute).not.toHaveBeenCalled();
    expect(
      container.querySelector("textarea[aria-label='Page content in markdown']"),
    ).not.toBeNull();
  });

  it("keeps edits visible and reports a save failure", async () => {
    harness.execute.mockRejectedValueOnce(new Error("Storage unavailable"));
    await render();
    await act(async () => button("Edit").click());
    const title = container.querySelector<HTMLInputElement>("input[aria-label='Page title']")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
        title,
        "Changed",
      );
      title.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => button("Save").click());
    expect(container.textContent).toContain("Could not save page. Storage unavailable");
    expect(container.querySelector("input[aria-label='Page title']")).not.toBeNull();
  });

  it("pins, restores a prior version, and routes Ask about this to the page", async () => {
    harness.page = { ...harness.page, body: "Current" };
    harness.events = [
      {
        id: "v1",
        at: "2026-01-01T00:00:00.000Z",
        type: "page.created",
        pageId: "page-one",
        title: "Earlier",
        body: "Original",
      },
    ];
    await render();
    await act(async () => button("Pin").click());
    expect(harness.execute).toHaveBeenCalledWith([
      { type: "page.update", input: { pageId: "page-one", pinned: true, reason: "Pinned page" } },
    ]);
    await act(async () => button("Restore").click());
    expect(harness.execute).toHaveBeenLastCalledWith([
      {
        type: "page.update",
        input: {
          pageId: "page-one",
          title: "Earlier",
          body: "Original",
          reason: "Restored prior version",
        },
      },
    ]);
    await act(async () => button("Ask about this").click());
    expect(harness.dismissTo).toHaveBeenCalledWith({
      pathname: "/chat",
      params: { pageId: "page-one" },
    });
  });
});
