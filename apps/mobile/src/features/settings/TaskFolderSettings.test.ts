// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";

import { changeFolder, currentFolder } from "../../db/phoneFolder";
import { TaskFolderSettings } from "./TaskFolderSettings.native";

vi.mock("react-native", () => vi.importActual<typeof import("react-native")>("react-native-web"));
vi.mock("../../db/phoneFolder", () => ({
  changeFolder: vi.fn(),
  currentFolder: vi.fn(),
  reconnectFolder: vi.fn(),
}));

it("stays at first launch after cancellation, a full folder or denied access and accepts a retry", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const container = document.createElement("div");
  const root = createRoot(container);
  const onConnected = vi.fn();
  vi.mocked(currentFolder).mockResolvedValue(null);
  vi.mocked(changeFolder)
    .mockRejectedValueOnce(Error("File picking was cancelled by the user"))
    .mockRejectedValueOnce(Error("Choose an empty folder"))
    .mockRejectedValueOnce(Error("EACCES: file:///private/path"))
    .mockResolvedValueOnce(undefined);
  async function choose() {
    const button = Array.from(
      container.querySelectorAll<HTMLElement>('[role="button"],button'),
    ).find((el) => el.textContent === "Choose folder");
    await act(async () => button!.click());
  }
  try {
    await act(async () => root.render(createElement(TaskFolderSettings, { onConnected })));
    await choose();
    expect(container.textContent).toContain("No folder selected");
    await choose();
    expect(container.textContent).toContain("already contains files");
    await choose();
    expect(container.textContent).toContain("needs permission");
    expect(container.textContent).not.toContain("private/path");
    expect(onConnected).not.toHaveBeenCalled();
    vi.mocked(currentFolder).mockResolvedValue({
      name: "Yatma",
      uri: "file:///Yatma",
      layout: "workspace",
    });
    await choose();
    expect(onConnected).toHaveBeenCalledTimes(1);
  } finally {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  }
});
