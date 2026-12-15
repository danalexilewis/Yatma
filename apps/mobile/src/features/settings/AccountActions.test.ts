// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";

import { AccountActions } from "./AccountActions";
import { shareEventsJsonl } from "../../export/jsonl";

vi.mock("react-native", () => vi.importActual<typeof import("react-native")>("react-native-web"));
vi.mock("../../export/jsonl", () => ({ shareEventsJsonl: vi.fn() }));

it("requires confirmation and retains a retry after incomplete deletion", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const container = document.createElement("div");
  const root = createRoot(container);
  const onDeleteAccount = vi
    .fn()
    .mockRejectedValueOnce(new Error("pending"))
    .mockResolvedValue(undefined);
  const onSignOut = vi.fn();
  async function press(label: string) {
    const button = Array.from(
      container.querySelectorAll<HTMLElement>('[role="button"],button'),
    ).find((el) => el.textContent === label);
    if (!button) throw new Error("Missing " + label);
    await act(async () => button.click());
  }
  try {
    await act(async () =>
      root.render(createElement(AccountActions, { signedIn: false, onDeleteAccount, onSignOut })),
    );
    expect(container.textContent).not.toContain("Delete account");
    vi.mocked(shareEventsJsonl).mockRejectedValueOnce(new Error("blocked"));
    await press("Export task history");
    expect(container.textContent).toContain("Export failed");
    await act(async () =>
      root.render(createElement(AccountActions, { signedIn: true, onDeleteAccount, onSignOut })),
    );
    await press("Delete account");
    await press("Cancel");
    expect(onDeleteAccount).not.toHaveBeenCalled();
    await press("Delete account");
    await press("Confirm deletion");
    expect(container.textContent).toContain("retry deletion");
    expect(onSignOut).not.toHaveBeenCalled();
    await press("Confirm deletion");
    expect(onDeleteAccount).toHaveBeenCalledTimes(2);
    expect(container.textContent).not.toContain("retry deletion");
    expect(container.textContent).not.toContain("Confirm deletion");
  } finally {
    await act(async () => root.unmount());
  }
});
