// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { TaskCover } from "./TaskCover";

vi.mock("../../sync/imageClient", () => ({
  imageSession: () => null,
  isStoredImageUrl: () => false,
  readStoredImage: vi.fn(),
}));
vi.mock("../../state/syncStatusAtom", () => ({ useSyncStatus: () => "connected" }));
vi.mock("expo-crypto", () => ({
  CryptoDigestAlgorithm: { SHA256: "SHA-256" },
  digestStringAsync: vi.fn().mockRejectedValue(new Error("Unavailable")),
}));
vi.mock("react-native", () => ({
  StyleSheet: { create: (styles: unknown) => styles },
  Text: ({ children }: { children: string }) => createElement("span", null, children),
  View: ({ children }: { children: unknown }) => createElement("div", null, children as never),
  Image: ({ source, onError }: { source: { uri: string }; onError: () => void }) =>
    createElement("img", { src: source.uri, onError }),
}));

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

async function render(imageUrl: string) {
  await act(async () =>
    root.render(
      createElement(TaskCover, {
        task: { id: "task-1", title: "My task", imageUrl },
        project: { imageUrl: "https://example.com/project.png" },
      }),
    ),
  );
}

describe("task cover lifecycle", () => {
  it("falls back to the project and accepts a replacement after an image fails", async () => {
    await render("https://example.com/broken.png");
    await act(async () => container.querySelector("img")!.dispatchEvent(new Event("error")));
    expect(container.querySelector("img")?.src).toBe("https://example.com/project.png");
    await render("https://example.com/replacement.png");
    expect(container.querySelector("img")?.src).toBe("https://example.com/replacement.png");
  });

  it("loads an Open Graph cover from a linked page", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response('<meta property="og:image" content="https://example.com/og.png">', {
            headers: { "content-type": "text/html" },
          }),
        ),
    );
    await act(async () =>
      root.render(
        createElement(TaskCover, {
          task: { id: "task-1", title: "Read https://example.com/article" },
        }),
      ),
    );
    expect(container.querySelector("img")?.src).toBe("https://example.com/og.png");
  });
});
