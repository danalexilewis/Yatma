// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { MessageWithRefs } from "./RefUnfurl";

vi.mock("../../sync/imageClient", () => ({ imageSession: () => null, isStoredImageUrl: () => false, readStoredImage: vi.fn() }));
vi.mock("../../state/syncStatusAtom", () => ({ useSyncStatus: () => "connected" }));
vi.mock("expo-crypto", () => ({
  CryptoDigestAlgorithm: { SHA256: "SHA-256" },
  digestStringAsync: vi.fn().mockResolvedValue("test-hash"),
}));
vi.mock("react-native", () => vi.importActual<typeof import("react-native")>("react-native-web"));
vi.mock("expo-router", () => ({
  Link: (props: { readonly children?: unknown }) => props.children ?? null,
}));
vi.mock("../task/TaskMetadata", () => ({ TaskMetadata: () => null }));
vi.mock("../task/TaskStatusCircle", () => ({ TaskStatusCircle: () => null }));
vi.mock("../task/useTaskInteraction", () => ({
  useTaskInteraction: () => ({
    task: undefined,
    pending: false,
    availability: "missing",
    error: null,
    setStatus: async () => {},
  }),
}));
vi.mock("../task/useTaskNavigation", () => ({
  useTaskNavigation: () => ({ openTask: () => {} }),
}));
vi.mock("../../state/atoms", () => ({
  useFoldedState: () => ({ tasks: new Map(), projects: new Map(), pages: new Map() }),
}));
vi.mock("../../state/selectors", () => ({ selectPage: () => undefined }));

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("multiline messages", () => {
  it("keeps paragraph breaks inside one wrapping text run", async () => {
    await act(async () => {
      root.render(createElement(MessageWithRefs, { text: "First line\n\nSecond line" }));
    });
    expect(container.textContent).toBe("First line\n\nSecond line");
    const block = container.querySelector("div");
    const text = container.querySelector("[role='text'], span, div");
    expect(block).toBeTruthy();
    expect(text?.textContent).toContain("First line");
    const styled = Array.from(container.querySelectorAll<HTMLElement>("*")).find((element) =>
      element.textContent?.includes("First line"),
    );
    expect(styled?.textContent).toContain("\n\n");
  });
});
