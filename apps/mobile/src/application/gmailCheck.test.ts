import {
  ContactId,
  DeviceId,
  generateEventId,
  ProjectId,
  type ProjectEmailRule,
} from "@yatma/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import {
  appendEvent,
  exportEventsJsonl,
  hydrateLocalState,
  selectLocalAccount,
  workspacePreference,
} from "../db/database";
import { gmailGrant, forgetGmail } from "./gmailAuth";
import { checkGmail, connectGmail, disconnectGmail, morningDue, readMailbox } from "./gmailCheck";
import { fetchProjectMail } from "./gmailMcp";

const { workspaces } = vi.hoisted(() => ({
  workspaces: new Map<string, Record<string, string>>(),
}));
vi.mock("../db/journal", () => ({
  readWorkspace: async (name: string) => ({ ...workspaces.get(name) }),
  commitWorkspace: async (name: string, _old: unknown, files: Record<string, string>) => {
    workspaces.set(name, files);
  },
}));
vi.mock("react-native", () => ({ Platform: { OS: "ios" } }));
vi.mock("expo-crypto", () => ({
  CryptoDigestAlgorithm: { SHA256: "SHA-256" },
  digestStringAsync: async (_algorithm: string, value: string) => "hash-" + value,
}));
vi.mock("./gmailMcp", () => ({ fetchProjectMail: vi.fn() }));
vi.mock("./gmailAuth", () => ({ gmailGrant: vi.fn(), forgetGmail: vi.fn() }));

const localTime = new Date(2026, 11, 15, 7, 30);
const email = "owner@example.org";
const accountId = "personal-account";
const projectId = ProjectId.make("p_AAAAAAA1");
const grant = { email, token: "secret-access" };
const rule = { kind: "domain", value: "garden.example" } as const;
const message = {
  id: "123",
  sender: "team@garden.example",
  title: "Garden plans",
  date: localTime.toISOString(),
  excerpt: "Only local content",
  url: null,
};
const result = { messages: [message], omitted: false };
function envelope() {
  return {
    v: 1 as const,
    id: generateEventId(),
    at: new Date().toISOString(),
    by: { kind: "user" as const, deviceId: DeviceId.make("gmail-test") },
    projectId,
  };
}
async function changeRules(emailRules: readonly ProjectEmailRule[]) {
  vi.setSystemTime(Date.now() + 1000);
  await appendEvent({ ...envelope(), type: "project.updated", set: { emailRules } });
}
async function connect() {
  const box = await connectGmail(accountId, null, new AbortController().signal);
  return { id: box.id, accountId };
}
async function read() {
  return readMailbox(await workspacePreference(accountId, "gmail.projectMail"));
}
beforeEach(async () => {
  vi.useFakeTimers();
  vi.setSystemTime(localTime);
  vi.resetAllMocks();
  workspaces.clear();
  vi.mocked(gmailGrant).mockResolvedValue(grant);
  vi.mocked(fetchProjectMail).mockResolvedValue(result);
  await selectLocalAccount(accountId);
  await appendEvent({ ...envelope(), type: "project.created", title: "Garden" });
  await changeRules([rule]);
});
afterEach(() => vi.useRealTimers());

describe("morning Gmail check", () => {
  it("checks contact addresses independently and drops mail after the last match is removed", async () => {
    await changeRules([]);
    const target = await connect();
    const contactId = ContactId.make("ct_12345678");
    vi.setSystemTime(Date.now() + 1000);
    await appendEvent({
      ...envelope(),
      type: "contact.changed",
      contactId,
      change: { kind: "create", name: "Sam", emails: [message.sender] },
    });
    expect((await checkGmail(target)).messages).toEqual([message]);
    expect(fetchProjectMail).toHaveBeenCalledWith(
      expect.objectContaining({
        rules: [{ kind: "address", value: message.sender }],
      }),
    );
    const files = workspaces.get("account-hash-" + accountId)!;
    expect(files["contacts/" + contactId + ".md"]).toContain(message.sender);
    expect(files["contacts/" + contactId + ".md"]).not.toContain(message.excerpt);
    expect(files["projects/" + projectId + ".md"]).not.toContain(message.sender);
    vi.setSystemTime(Date.now() + 1000);
    await appendEvent({
      ...envelope(),
      type: "contact.changed",
      contactId,
      change: { kind: "remove" },
    });
    expect((await checkGmail(target)).messages).toEqual([]);
    expect(fetchProjectMail).toHaveBeenCalledTimes(1);
    expect(
      workspaces.get("account-hash-" + accountId)!["contacts/" + contactId + ".md"],
    ).toBeUndefined();
  });

  it("uses the configured local cutoff, including a check before it, and catches up after days away", async () => {
    const target = await connect();
    await workspacePreference(accountId, "preference.morningReview", () =>
      JSON.stringify({ time: "09:45" }),
    );
    const first = await checkGmail(target);
    expect(first.messages).toEqual([message]);
    expect(fetchProjectMail).toHaveBeenCalledWith(
      expect.objectContaining({ since: Date.now() - 86_400_000, rules: [rule] }),
    );
    vi.setSystemTime(new Date(2026, 11, 15, 9, 44));
    await checkGmail(target);
    expect(fetchProjectMail).toHaveBeenCalledTimes(1);
    vi.setSystemTime(new Date(2026, 11, 15, 9, 45));
    vi.mocked(fetchProjectMail).mockResolvedValue({ messages: [], omitted: false });
    const [morning, same] = await Promise.all([checkGmail(target), checkGmail(target)]);
    expect(same).toEqual(morning);
    expect(morning.added).toEqual([]);
    expect(morning.messages).toEqual([message]);
    expect(fetchProjectMail).toHaveBeenCalledTimes(2);
    expect(morningDue("09:45", morning.checkedAt, new Date())).toBe(false);
    await checkGmail(target);
    expect(fetchProjectMail).toHaveBeenCalledTimes(2);
    vi.setSystemTime(new Date(2026, 11, 19, 13));
    await checkGmail(target);
    expect(fetchProjectMail).toHaveBeenLastCalledWith(
      expect.objectContaining({ since: morning.checkedAt! - 300000, known: new Set(["123"]) }),
    );
    expect(vi.mocked(gmailGrant).mock.calls.map((call) => call[0])).toEqual([
      true,
      false,
      false,
      false,
    ]);
  });

  it("keeps mail out of tasks, review and export, prunes locally and stops when disconnected", async () => {
    const target = await connect();
    await checkGmail(target);
    const { folded } = await hydrateLocalState();
    expect(folded.tasks.size).toBe(0);
    expect(folded.reviewItems.size).toBe(0);
    expect(await exportEventsJsonl()).not.toContain(message.excerpt);
    const files = workspaces.get("account-hash-" + accountId)!;
    expect(JSON.stringify(files)).not.toContain(grant.token);
    expect(files["projects/" + projectId + ".md"]).toContain(rule.value);
    expect(files["projects/" + projectId + ".md"]).not.toContain(message.excerpt);
    await changeRules([]);
    expect((await checkGmail(target)).messages).toEqual([]);
    expect(fetchProjectMail).toHaveBeenCalledTimes(1);
    await disconnectGmail(target);
    expect(await read()).toBeNull();
    expect(forgetGmail).toHaveBeenCalledWith(email, target.id);
    await expect(checkGmail(target)).rejects.toThrow("connection changed");
  });

  it("keeps the previous checkpoint after network failure and refuses late writes after rule changes or disconnect", async () => {
    const target = await connect();
    const first = await checkGmail(target);
    vi.mocked(fetchProjectMail).mockRejectedValueOnce(Error("offline"));
    await expect(checkGmail(target, { manual: true })).rejects.toThrow("offline");
    expect(await read()).toEqual(first);
    vi.mocked(fetchProjectMail).mockImplementationOnce(async () => {
      await changeRules([{ kind: "subject", value: "new project" }]);
      return result;
    });
    await expect(checkGmail(target, { manual: true })).rejects.toThrow("rules or results changed");
    expect(await read()).toEqual(first);
    vi.mocked(fetchProjectMail).mockImplementationOnce(async () => {
      await disconnectGmail(target);
      return result;
    });
    await expect(checkGmail(target, { manual: true })).rejects.toThrow("connection changed");
    expect(await read()).toBeNull();
  });

  it("rejects another mailbox and only refreshes the explicitly bound workspace when headless", async () => {
    const target = await connect();
    vi.mocked(gmailGrant).mockResolvedValueOnce({ ...grant, email: "stranger@example.net" });
    await expect(checkGmail(target)).rejects.toThrow("Gmail account changed");
    expect(fetchProjectMail).not.toHaveBeenCalled();
    await selectLocalAccount(null);
    await expect(checkGmail(target)).rejects.toThrow("Account changed");
    await checkGmail(target, { background: true });
    expect(await workspacePreference(null, "gmail.projectMail")).toBeNull();
    await selectLocalAccount(accountId);
    expect((await read())?.messages).toEqual([message]);
  });
});
