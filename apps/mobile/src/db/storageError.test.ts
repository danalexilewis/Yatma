import { afterEach, describe, expect, it, vi } from "vite-plus/test";

const { platform } = vi.hoisted(() => ({ platform: { OS: "web" } }));
vi.mock("react-native", () => ({ Platform: platform }));

import { isRetryableStorageError, storageErrorMessage } from "./runtime";

afterEach(() => {
  platform.OS = "web";
});

describe("storage errors", () => {
  it("keeps the https guidance for a browser that cannot take a storage lock", () => {
    expect(storageErrorMessage(new Error("Web Locks are unavailable"))).toContain("HTTPS");
  });

  it("reports exhausted storage", () => {
    expect(storageErrorMessage(new Error("QuotaExceededError"))).toContain("Free up space");
  });

  it("treats an interrupted write as retryable without blaming the browser", () => {
    const error = Object.assign(new Error("interrupted"), { name: "AbortError" });
    expect(isRetryableStorageError(error)).toBe(true);
    expect(storageErrorMessage(error)).toContain("Reload this page");
    expect(storageErrorMessage(error)).not.toContain("HTTPS");
  });
});
