// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { ImageUploadButton } from "./ImageUploadButton";

const harness = vi.hoisted(() => ({
  accountId: "account-one",
  connected: true,
  engine: { client: { getImageSettings: vi.fn() } },
  pick: vi.fn(),
  upload: vi.fn(),
}));
vi.mock("react-native", () => vi.importActual<typeof import("react-native")>("react-native-web"));
vi.mock("expo-image-picker", () => ({ launchImageLibraryAsync: harness.pick }));
vi.mock("../../state/atoms", () => ({
  useAppStore: () => ({ state: { accountId: harness.accountId } }),
}));
vi.mock("../../sync/imageClient", () => ({ uploadStoredImage: harness.upload }));
vi.mock("../../state/syncStatusAtom", () => ({
  useSyncStatus: () => (harness.connected ? "connected" : "idle"),
}));
vi.mock("../../sync/engine", () => ({
  getSyncEngine: () => (harness.connected ? harness.engine : null),
}));

let root: Root;
let container: HTMLDivElement;
const onUploaded = vi.fn();
const png = btoa(String.fromCharCode(137, 80, 78, 71, 13, 10, 26, 10));

beforeEach(() => {
  vi.resetAllMocks();
  harness.connected = true;
  harness.engine.client.getImageSettings.mockResolvedValue({ private: true });
  harness.accountId = "account-one";
  harness.pick.mockResolvedValue({
    canceled: false,
    assets: [{ base64: png, mimeType: "image/png" }],
  });
  harness.upload.mockResolvedValue(
    "https://yatma.test/api/images/48eecff0-b69b-48e4-95b1-94238b5132cb",
  );
  onUploaded.mockResolvedValue(undefined);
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
  await act(async () =>
    root.render(createElement(ImageUploadButton, { entityId: "task-one", onUploaded })),
  );
}
async function choose() {
  await act(async () => container.querySelector<HTMLElement>('[role="button"]')!.click());
}

describe("image selection", () => {
  it("opens the picker only when private image storage is available", async () => {
    harness.connected = false;
    await render();
    expect(container.textContent).toBe("");
    harness.connected = true;
    await render();
    harness.engine.client.getImageSettings.mockRejectedValueOnce(Error("Storage unavailable"));
    await choose();
    expect(harness.pick).not.toHaveBeenCalled();
    expect(container.textContent).toContain("Storage unavailable");
    harness.pick.mockResolvedValueOnce({ canceled: true });
    await choose();
    expect(harness.pick).toHaveBeenCalledTimes(1);
    expect(onUploaded).not.toHaveBeenCalled();
  });

  it("attaches the stable URL only after upload, using the actual image bytes", async () => {
    await render();
    await choose();
    expect(harness.upload).toHaveBeenCalledWith(
      Uint8Array.from(atob(png), (char) => char.charCodeAt(0)),
      "image/png",
    );
    expect(onUploaded).toHaveBeenCalledWith(
      "https://yatma.test/api/images/48eecff0-b69b-48e4-95b1-94238b5132cb",
    );
  });

  it("leaves the task unchanged on a failed upload and exposes the error", async () => {
    harness.upload.mockRejectedValue(new Error("Reconnect and retry."));
    await render();
    await choose();
    expect(onUploaded).not.toHaveBeenCalled();
    expect(container.textContent).toContain("Reconnect and retry.");
  });

  it("does not attach a completed upload after the account changes", async () => {
    let finish!: (uri: string) => void;
    harness.upload.mockImplementation(
      () =>
        new Promise<string>((resolve) => {
          finish = resolve;
        }),
    );
    await render();
    await choose();
    harness.accountId = "account-two";
    await render();
    await act(async () =>
      finish("https://yatma.test/api/images/48eecff0-b69b-48e4-95b1-94238b5132cb"),
    );
    expect(onUploaded).not.toHaveBeenCalled();
  });
});
