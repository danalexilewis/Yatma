// @vitest-environment happy-dom
import { act, createElement, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vite-plus/test";

import { AuthProvider } from "./AuthProvider";
import { usePersonalCloud, type PersonalCloud } from "./workspaceContext";

const h = vi.hoisted(() => ({
  userId: null as string | null,
  state: { accountId: null as string | null, ready: true, deviceId: "device" },
  navigate: vi.fn(),
  switchLocalAccount: vi.fn(async () => {}),
  bind: vi.fn(),
  start: vi.fn(),
  stop: vi.fn(),
  load: vi.fn(),
  save: vi.fn(),
  verify: vi.fn(),
  setStatus: vi.fn(),
}));
vi.mock("@clerk/expo", () => ({
  ClerkProvider: ({ children }: { children: ReactNode }) => children,
  useAuth: () => ({
    isLoaded: true,
    isSignedIn: !!h.userId,
    userId: h.userId,
    sessionId: "session",
  }),
}));
vi.mock("@clerk/expo/token-cache", () => ({ tokenCache: {} }));
vi.mock("expo-router", () => ({ useRouter: () => ({ navigate: h.navigate }) }));
vi.mock("../../state/atoms", () => ({ useAppStore: () => h }));
vi.mock("../../state/syncStatusAtom", () => ({ useSetSyncStatus: () => h.setStatus }));
vi.mock("../../db/database", () => ({ bindWorkspaceOrigin: h.bind }));
vi.mock("../../sync/engine", () => ({ startSyncEngine: h.start }));
vi.mock("./workspaceKey", () => ({ loadWorkspaceKey: h.load, storeWorkspaceKey: h.save }));
vi.mock("./personalWorkspace", () => ({
  prepareWorkspace: async (_owner: string, origin: string) => ({ origin }),
  verifyWorkspace: h.verify,
  workspaceSession: (key: { origin: string }) => ({
    ...key,
    getToken: async () => "personal-token",
  }),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("resumes setup after Clerk sign-in and syncs only a verified personal workspace", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubEnv("EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY", "pk_test_hosted");
  vi.stubEnv("EXPO_PUBLIC_SYNC_URL", "https://shared.example/rpc");
  const root = createRoot(document.createElement("div"));
  let cloud: PersonalCloud | null = null;
  function Account() {
    cloud = usePersonalCloud();
    return null;
  }
  async function render() {
    await act(async () =>
      root.render(createElement(AuthProvider, { children: createElement(Account) })),
    );
  }
  const owner = "user_a";
  const origin = "https://yatma.example.workers.dev";
  h.start.mockReturnValue({ stop: h.stop });
  try {
    await render();
    h.userId = owner;
    await render();
    expect(h.switchLocalAccount).toHaveBeenCalledWith(owner);
    expect(h.navigate).not.toHaveBeenCalled();
    h.state.accountId = owner;
    await render();
    expect(h.navigate).toHaveBeenCalledExactlyOnceWith("/(auth)/sign-in");
    expect(h.start).not.toHaveBeenCalled();
    h.verify.mockRejectedValueOnce(new Error("wrong server"));
    await expect(cloud!.connect(origin, "code")).rejects.toThrow("wrong server");
    expect(h.bind).not.toHaveBeenCalled();
    expect(h.save).not.toHaveBeenCalled();
    expect(h.start).not.toHaveBeenCalled();
    await act(() => cloud!.connect(origin, "code"));
    expect(h.bind).toHaveBeenCalledWith(owner, origin);
    expect(h.save).toHaveBeenCalledWith(owner, { origin });
    expect(h.start).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ url: origin + "/rpc" }),
    );
    const { getToken } = h.start.mock.calls[0]![0];
    await expect(getToken()).resolves.toBe("personal-token");
    h.userId = null;
    await render();
    expect(h.stop).toHaveBeenCalledOnce();
    await expect(getToken()).resolves.toBeNull();
  } finally {
    await act(async () => root.unmount());
  }
});
