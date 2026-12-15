import { DeviceId, EventId, TaskId } from "@yatma/core";
import { beforeEach, expect, it, vi } from "vite-plus/test";
import { decodeAgentJournal, stageAgentJournalRecord } from "./agentJournal";
import {
  appendAgentJournalRecord,
  commitLocalAgentBatch,
  readAgentJournal,
  wipeLocalData,
} from "./database";

const storage = vi.hoisted(() => ({ files: {} as Record<string, string>, fail: false }));
vi.mock("./journal", () => ({
  readWorkspace: async () => ({ ...storage.files }),
  commitWorkspace: async (_name: string, _before: unknown, after: Record<string, string>) => {
    if (storage.fail) throw Error("Storage unavailable");
    storage.files = after;
  },
}));
vi.mock("react-native", () => ({ Platform: { OS: "ios" } }));
vi.mock("expo-crypto", () => ({
  CryptoDigestAlgorithm: { SHA256: "SHA-256" },
  digestStringAsync: async (_algorithm: string, value: string) => `hash-${value}`,
}));

const input = { id: "a", kind: "intent", threadId: "thread", turnId: "turn", timestamp: 1 };
const task = {
  v: 1 as const,
  id: EventId.make("00000000000000000000000001"),
  at: "2026-12-15T00:00:00.000Z",
  by: { kind: "user" as const, deviceId: DeviceId.make("device-test") },
  type: "task.created" as const,
  taskId: TaskId.make("t_AAAAAAA1"),
  projectId: null,
  title: "Test task",
  status: "todo" as const,
  quadrant: null,
  position: "p1",
};

beforeEach(() => {
  storage.files = {};
  storage.fail = false;
});

it("rejects torn records, unsupported versions and duplicate ordinals", () => {
  const { text } = stageAgentJournalRecord(undefined, input);
  expect(() => decodeAgentJournal(text.trimEnd())).toThrow("Incomplete");
  expect(() => decodeAgentJournal(text.replace('"version":1', '"version":2'))).toThrow("Invalid");
  expect(() => decodeAgentJournal(text + text)).toThrow("Invalid");
});

it("serializes concurrent append and idempotent replay and keeps damaged bytes", async () => {
  const records = await Promise.all([
    appendAgentJournalRecord(input, null),
    appendAgentJournalRecord({ ...input, id: "b" }, null),
    appendAgentJournalRecord(input, null),
  ]);
  expect(records.map((record) => record.ordinal)).toEqual([1, 2, 1]);
  await expect(appendAgentJournalRecord({ ...input, kind: "applied" }, null)).rejects.toThrow("conflict");
  await expect(readAgentJournal("different")).rejects.toThrow("Account changed");
  storage.files["agent.jsonl"] += "{";
  const damaged = storage.files["agent.jsonl"];
  await expect(appendAgentJournalRecord({ ...input, id: "c" }, null)).rejects.toThrow("Incomplete");
  expect(storage.files["agent.jsonl"]).toBe(damaged);
});

it("commits task and receipt together, rejects replay and wipes private history", async () => {
  const receipt = { ...input, kind: "applied" };
  storage.fail = true;
  await expect(commitLocalAgentBatch([task], receipt, null)).rejects.toThrow("unavailable");
  expect(storage.files).toEqual({});
  storage.fail = false;
  await commitLocalAgentBatch([task], receipt, null);
  expect(storage.files["tasks/t_AAAAAAA1.md"]).toContain("Test task");
  expect(await readAgentJournal(null)).toEqual([expect.objectContaining(receipt)]);
  await expect(commitLocalAgentBatch([task], receipt, null)).rejects.toThrow("already committed");
  await wipeLocalData();
  expect(await readAgentJournal(null)).toEqual([]);
});
