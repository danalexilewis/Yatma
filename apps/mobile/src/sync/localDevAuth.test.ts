import { describe, expect, it } from "vite-plus/test";

import {
  disconnectedChatMessage,
  LOCAL_DEV_TEST_TOKEN,
  resolveSyncAuth,
  tokenForSyncAuth,
} from "./localDevAuth";

const url = "wss://yatma.example.com/rpc";

describe("local-dev sync auth", () => {
  it("never sends a signed-in account to the build-time server", () => {
    expect(
      resolveSyncAuth({
        isDev: true,
        isSignedIn: true,
        userId: "user_abc",
        syncUrl: url,
      }),
    ).toBeNull();
  });

  it("uses the test-token stub when unsigned in development", () => {
    expect(
      resolveSyncAuth({
        isDev: true,
        isSignedIn: false,
        userId: null,
        syncUrl: url,
      }),
    ).toEqual({ tokenMode: "test-token", url });
  });

  it("does not connect unsigned release builds even when a Worker URL is set", () => {
    expect(
      resolveSyncAuth({
        isDev: false,
        isSignedIn: false,
        userId: null,
        syncUrl: url,
      }),
    ).toBeNull();
  });

  it("does not connect without a Worker URL", () => {
    expect(
      resolveSyncAuth({
        isDev: true,
        isSignedIn: false,
        userId: null,
        syncUrl: null,
      }),
    ).toBeNull();
  });

  it("returns the well-known stub for test-token mode and the workspace signer otherwise", async () => {
    expect(
      await tokenForSyncAuth({ tokenMode: "test-token", url }, async () => "workspace-proof"),
    ).toBe(LOCAL_DEV_TEST_TOKEN);
    expect(
      await tokenForSyncAuth({ tokenMode: "personal", url }, async () => "workspace-proof"),
    ).toBe("workspace-proof");
  });

  it("tells Metro how to connect when the Worker URL is missing", () => {
    expect(disconnectedChatMessage(true, "")).toContain("EXPO_PUBLIC_SYNC_URL");
    expect(disconnectedChatMessage(false, "")).toContain("Connect to chat with Yatma");
  });
});
