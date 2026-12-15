// @vitest-environment happy-dom
import { DeliverableId } from "@yatma/core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

const copyDeliverableBody = vi.hoisted(() => vi.fn(async () => {}));
const shareDeliverableFile = vi.hoisted(() => vi.fn(async () => {}));

vi.stubGlobal("__DEV__", true);
vi.mock("../../sync/imageClient", () => ({
  imageSession: () => null,
  isStoredImageUrl: () => false,
  readStoredImage: vi.fn(),
}));
vi.mock("../../state/syncStatusAtom", () => ({ useSyncStatus: () => "connected" }));
vi.mock("expo-crypto", () => ({
  CryptoDigestAlgorithm: { SHA256: "SHA-256" },
  digestStringAsync: vi.fn().mockResolvedValue("test-hash"),
}));
vi.mock("react-native", async () => {
  const native = await vi.importActual<typeof import("react-native")>("react-native-web");
  // The DOM harness does not dispatch CSS animationend on modal dismissal.
  const react = await import("react");
  return {
    ...native,
    Modal: (props: import("react-native").ModalProps) =>
      react.createElement(native.Modal, { ...props, animationType: "none" }),
  };
});
vi.mock("react-native-safe-area-context", async () => ({
  SafeAreaView: (await import("react-native")).View,
}));
vi.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
vi.mock("expo-router", () => ({
  Link: (props: { readonly children?: unknown }) => props.children ?? null,
}));
vi.mock("../../ui/IconButton", async () => {
  const react = await import("react");
  return {
    IconButton: (props: { readonly accessibilityLabel: string; readonly onPress?: () => void }) =>
      react.createElement("button", {
        "aria-label": props.accessibilityLabel,
        onClick: props.onPress,
      }),
  };
});
vi.mock("../task/TaskMetadata", () => ({ TaskMetadata: () => null }));
vi.mock("../task/TaskStatusCircle", () => ({ TaskStatusCircle: () => null }));
vi.mock("../task/useTaskNavigation", () => ({
  useTaskNavigation: () => ({ openTask: vi.fn() }),
}));
vi.mock("../task/useTaskInteraction", () => ({
  useTaskInteraction: () => ({
    task: undefined,
    pending: false,
    availability: "available",
    error: null,
    setStatus: vi.fn(),
  }),
}));
vi.mock("../../state/atoms", () => ({
  useFoldedState: () => ({ tasks: new Map(), projects: new Map(), pages: new Map() }),
}));
vi.mock("../../state/selectors", () => ({ selectPage: () => undefined }));
vi.mock("./deliverableActions", () => ({
  copyDeliverableBody,
  shareDeliverableFile,
}));

import { DeliverableCard } from "./DeliverableCard";

let container: HTMLDivElement;
let root: Root;

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  copyDeliverableBody.mockClear();
  shareDeliverableFile.mockClear();

  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

function control(label: string) {
  const element = container.querySelector(`[aria-label="${label}"]`);
  if (!element) throw new Error(`Missing control: ${label}`);
  return element;
}

async function press(label: string) {
  await act(async () => {
    control(label).dispatchEvent(new MouseEvent("click", { bubbles: true, button: 0 }));
  });
}

describe("deliverable cards", () => {
  it("copies the exact copy-card text", async () => {
    await act(async () => {
      root.render(
        createElement(DeliverableCard, {
          deliverable: {
            id: DeliverableId.make("d_AAAAAAAA"),
            kind: "copy",
            title: "Follow-up to Alex",
            body: "Hi Alex, can we meet tomorrow?",
          },
        }),
      );
    });
    expect(container.textContent).toContain("Hi Alex, can we meet tomorrow?");
    await press("Copy");
    expect(copyDeliverableBody).toHaveBeenCalledExactlyOnceWith("Hi Alex, can we meet tomorrow?");
  });

  it("opens and shares a file card as text", async () => {
    const body = `# Weekly report\n\n${"Shipped the chat cards. ".repeat(12)}Full report ending.`;
    await act(async () => {
      root.render(
        createElement(DeliverableCard, {
          deliverable: {
            id: DeliverableId.make("d_BBBBBBBB"),
            kind: "file",
            title: "Weekly report",
            filename: "weekly-report.md",
            body,
          },
        }),
      );
    });
    expect(container.textContent).toContain("weekly-report.md");
    await press("Download");
    expect(shareDeliverableFile).toHaveBeenCalledExactlyOnceWith({
      filename: "weekly-report.md",
      body,
    });
    await press("Open");
    expect(container.textContent).toContain("Shipped the chat cards.");
    expect(document.body.textContent).toContain("Full report ending.");
    await press("Download");
    expect(shareDeliverableFile).toHaveBeenLastCalledWith({ filename: "weekly-report.md", body });
    const close = document.body.querySelector<HTMLButtonElement>('[aria-label="Close"]');
    expect(close).toBeTruthy();
    await act(async () => close!.click());
    expect(document.body.textContent).not.toContain("Full report ending.");
  });

  it("keeps copy available and reports share errors", async () => {
    shareDeliverableFile.mockRejectedValueOnce(
      new Error("Sharing is not available on this device"),
    );
    await act(async () => {
      root.render(
        createElement(DeliverableCard, {
          deliverable: {
            id: DeliverableId.make("d_CCCCCCCC"),
            kind: "file",
            title: "Legacy report",
            filename: "legacy-report.txt",
            body: "Legacy-safe text",
          },
        }),
      );
    });
    expect(container.querySelector('[aria-label="Copy"]')).not.toBeNull();
    await press("Download");
    expect(container.textContent).toContain("Could not download");
    copyDeliverableBody.mockRejectedValueOnce(new Error("Denied"));
    await press("Copy");
    expect(container.textContent).toContain("Check clipboard permission");
    await press("Copy");
    expect(container.textContent).not.toContain("Check clipboard permission");
    expect(container.textContent).toContain("Copied");
  });
});
