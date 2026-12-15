import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { gmailGrant, forgetGmail } from "./gmailAuth";
import { scheduleGmail } from "./gmailBackground";
import { gmailScope } from "./gmailMcp";

const native = vi.hoisted(() => ({
  os: "android",
  binding: null as string | null,
  registered: false,
  run: undefined as undefined | (() => Promise<string>),
  expire: undefined as undefined | (() => void),
  check: vi.fn(),
  register: vi.fn(),
  unregister: vi.fn(),
  remove: vi.fn(),
  google: {
    configure: vi.fn(),
    hasPlayServices: vi.fn(),
    signIn: vi.fn(),
    signInSilently: vi.fn(),
    getTokens: vi.fn(),
    getCurrentUser: vi.fn(),
    signOut: vi.fn(),
  },
}));
vi.mock("react-native", () => ({
  Platform: {
    get OS() {
      return native.os;
    },
  },
}));
vi.mock("@react-native-google-signin/google-signin", () => ({ GoogleSignin: native.google }));
vi.mock("./gmailCheck", () => ({ checkGmail: native.check }));
vi.mock("expo-task-manager", () => ({
  defineTask: (_task: string, run: typeof native.run) => {
    native.run = run;
  },
  isTaskRegisteredAsync: async () => native.registered,
}));
vi.mock("expo-secure-store", () => ({
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 1,
  setItemAsync: async (_key: string, value: string) => {
    native.binding = value;
  },
  getItemAsync: async () => native.binding,
  deleteItemAsync: async () => {
    native.binding = null;
  },
}));
vi.mock("expo-background-task", () => ({
  BackgroundTaskResult: { Success: "success", Failed: "failed" },
  BackgroundTaskStatus: { Available: 2 },
  getStatusAsync: async () => 2,
  registerTaskAsync: native.register,
  unregisterTaskAsync: native.unregister,
  addExpirationListener: (expire: typeof native.expire) => {
    native.expire = expire;
    return { remove: native.remove };
  },
}));

const email = "me@example.org";
const target = { accountId: "workspace", id: "connection" };
const user = { user: { email }, scopes: [gmailScope] };
const { google } = native;

beforeEach(() => {
  vi.resetAllMocks();
  native.os = "android";
  native.binding = null;
  native.registered = false;
  native.expire = undefined;
  native.register.mockImplementation(async () => {
    native.registered = true;
  });
  google.getCurrentUser.mockReturnValue(user);
  google.signIn.mockResolvedValue({ type: "success", data: user });
  google.signInSilently.mockResolvedValue({ type: "success", data: user });
  google.getTokens.mockResolvedValue({ accessToken: "fake" });
});

describe("native Gmail connection", () => {
  it("only prompts on setup and checks the mailbox again after token renewal", async () => {
    expect(await gmailGrant(true, target.id)).toEqual({ token: "fake", email });
    expect(google.configure).toHaveBeenCalledWith(
      expect.objectContaining({ scopes: [gmailScope] }),
    );
    expect(await gmailGrant(false, target.id, email)).toEqual({ token: "fake", email });
    expect(google.signIn).toHaveBeenCalledTimes(1);
    expect(google.hasPlayServices).toHaveBeenCalledTimes(1);
    expect(google.signInSilently).toHaveBeenCalledTimes(1);
    google.getCurrentUser.mockReturnValue({ user: { email: "another@example.org" } });
    await expect(gmailGrant(false, target.id, email)).rejects.toThrow("account changed");
    await forgetGmail(email, target.id);
    expect(google.signOut).not.toHaveBeenCalled();
  });
  it("never requests tokens if the account or scope is wrong", async () => {
    await expect(gmailGrant(false, target.id, "someone@example.org")).rejects.toThrow(
      "same Gmail account",
    );
    google.signInSilently.mockResolvedValue({ type: "success", data: { ...user, scopes: [] } });
    await expect(gmailGrant(false, target.id, email)).rejects.toThrow("Allow read access");
    expect(google.getTokens).not.toHaveBeenCalled();
    expect(google.signIn).not.toHaveBeenCalled();
  });
  it("registers once, only passes the bound connection to the check, and stops on disconnect", async () => {
    await Promise.all([scheduleGmail(target), scheduleGmail(target)]);
    expect(native.register).toHaveBeenCalledTimes(1);
    expect(JSON.parse(native.binding!)).toEqual(target);
    expect(await native.run!()).toBe("success");
    expect(native.check).toHaveBeenCalledWith(
      target,
      expect.objectContaining({ background: true }),
    );
    expect(native.expire).toBeUndefined();
    await scheduleGmail(null);
    expect(native.unregister).toHaveBeenCalledOnce();
    expect(native.binding).toBeNull();
    await native.run!();
    expect(native.check).toHaveBeenCalledTimes(1);
  });
  it("aborts iOS work on expiration and removes the listener", async () => {
    native.os = "ios";
    await scheduleGmail(target);
    native.check.mockImplementationOnce(async (_target, { signal }) => {
      native.expire!();
      signal.throwIfAborted();
    });
    expect(await native.run!()).toBe("failed");
    expect(native.remove).toHaveBeenCalledOnce();
  });
});
