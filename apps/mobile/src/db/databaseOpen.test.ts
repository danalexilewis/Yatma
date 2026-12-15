import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

const { readWorkspace, commitWorkspace } = vi.hoisted(() => ({
  readWorkspace: vi.fn(),
  commitWorkspace: vi.fn(),
}));
vi.mock("./journal", () => ({ readWorkspace, commitWorkspace }));
vi.mock("expo-crypto", () => ({}));
vi.mock("react-native", () => ({ Platform: { OS: "web" } }));

beforeEach(() => {
  vi.stubGlobal("navigator", {
    locks: {
      request: async (_name: string, _options: unknown, task: () => Promise<unknown>) => task(),
    },
  });
  vi.resetModules();
  readWorkspace.mockReset().mockResolvedValue({});
  commitWorkspace.mockReset();
  Reflect.deleteProperty(globalThis, "__yatmaDatabaseRuntime");
});

afterEach(() => vi.unstubAllGlobals());

describe("workspace initialization", () => {
  it("leaves files untouched when the browser cannot coordinate writes", async () => {
    vi.stubGlobal("navigator", {});
    const api = await import("./database");
    await expect(api.openDatabase()).rejects.toThrow("Web Locks are unavailable");
    expect(readWorkspace).not.toHaveBeenCalled();
    expect(commitWorkspace).not.toHaveBeenCalled();
  });

  it("retries a failed recovery without replacing the workspace", async () => {
    readWorkspace.mockRejectedValueOnce(new Error("Workspace unavailable"));
    const api = await import("./database");
    await expect(api.openDatabase()).rejects.toThrow("Workspace unavailable");
    expect(commitWorkspace).not.toHaveBeenCalled();
    await expect(api.openDatabase()).resolves.toBeUndefined();
    expect(readWorkspace).toHaveBeenCalledWith("personal");
  });

  it("keeps writes serialized across Fast Refresh", async () => {
    const before = await import("./database");
    let releaseWrite!: () => void;
    const pendingWrite = before.withLocalWriteLock(
      () =>
        new Promise<void>((resolve) => {
          releaseWrite = resolve;
        }),
    );
    await vi.waitFor(() => expect(releaseWrite).toBeTypeOf("function"));
    vi.resetModules();
    const after = await import("./database");
    const nextWrite = vi.fn(async () => {});
    const queuedWrite = after.withLocalWriteLock(nextWrite);
    await Promise.resolve();
    expect(nextWrite).not.toHaveBeenCalled();
    releaseWrite();
    await Promise.all([pendingWrite, queuedWrite]);
    expect(nextWrite).toHaveBeenCalledTimes(1);
  });
});
