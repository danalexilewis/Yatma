import { afterEach, describe, expect, it, vi } from "vite-plus/test";

const { platform } = vi.hoisted(() => ({ platform: { OS: "web" } }));
vi.mock("react-native", () => ({ Platform: platform }));
vi.mock("expo-sqlite", () => ({}));

import { isRetryableStorageError, storageErrorMessage } from "./runtime";

afterEach(() => {
  platform.OS = "web";
});

describe("storage errors", () => {
  it("keeps the https guidance for a browser that cannot take a storage lock", () => {
    expect(storageErrorMessage(new Error("Web Locks are unavailable"))).toContain("HTTPS");
  });

  it("tells a locked file to close the other tab", () => {
    expect(
      storageErrorMessage(new Error("NoModificationAllowedError: createSyncAccessHandle")),
    ).toContain("Close the other Yatma tabs");
  });

  it("treats a wedged SQLite worker as retryable without blaming the browser", () => {
    const error = new Error("Error: Error code 21: bad parameter or other API misuse");
    expect(isRetryableStorageError(error)).toBe(true);
    expect(storageErrorMessage(error)).toContain("Reload this page");
    expect(storageErrorMessage(error)).not.toContain("HTTPS");
  });
});
