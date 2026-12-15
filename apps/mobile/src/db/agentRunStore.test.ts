import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { expect, it, vi } from "vite-plus/test";

import { DeviceId, EventId, TaskId } from "@yatma/core";

import { beginAgentRequest, commitAgentAttemptEdit } from "../application/agentAttemptEffects";
import { recoverAgentEdit } from "../application/recoverAgentEdit";
import { createAgentRunStore } from "./agentRunStore";
import { commitLocalAgentBatch, readAgentJournal } from "./database";

const fixture = vi.hoisted(() => ({ workspace: "" }));
vi.mock("react-native", () => ({ Platform: { OS: "ios" } }));
vi.mock("expo-crypto", () => ({
  CryptoDigestAlgorithm: { SHA256: "SHA-256" },
  digestStringAsync: async (_algorithm: string, text: string) => createHash("sha256").update(text).digest("hex"),
}));
vi.mock("./files", () => ({
  async openFiles() {
    const root = fixture.workspace;
    return {
      async list() {
        return readdirSync(root, { recursive: true, withFileTypes: true })
          .filter(entry => entry.isFile())
          .map(entry => join(entry.parentPath, entry.name).slice(root.length + 1));
      },
      async read(path: string) {
        const file = join(root, path);
        return existsSync(file) ? readFileSync(file, "utf8") : null;
      },
      async write(path: string, text: string) {
        const file = join(root, path);
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, text);
      },
      async remove(path: string) { rmSync(join(root, path), { force: true }); },
    };
  },
}));

function adapt(database: DatabaseSync) {
  return createAgentRunStore({
    async exec(sql) { database.exec(sql); },
    async run(sql, ...params) { return { changes: Number(database.prepare(sql).run(...params).changes) }; },
    async first<T>(sql: string, ...params: string[]) {
      return (database.prepare(sql).get(...params) as T | undefined) ?? null;
    },
  });
}

it("rolls back a killed SQLite writer and recovers a committed workspace receipt on reopen", async () => {
  const directory = mkdtempSync(join(tmpdir(), "yatma-agent-"));
  try {
    fixture.workspace = join(directory, "workspace");
    mkdirSync(fixture.workspace);
    const path = join(directory, "runs.db");
    const edit = { id: "edit", runId: "run", digest: "digest", targetRevision: "old" };
    const database = new DatabaseSync(path);
    try {
      const store = await adapt(database);
      await store.start(edit.runId);
      await store.stageEdit(edit, 1);
      await expect(store.stageEdit({ ...edit, digest: "changed" }, 1)).rejects.toThrow("conflict");
    } finally {
      database.close();
    }

    expect(await readAgentJournal(null)).toEqual([]);
    await commitLocalAgentBatch([{
      v: 1,
      id: EventId.make("00000000000000000000000001"),
      at: "2026-12-15T00:00:00.000Z",
      by: { kind: "user", deviceId: DeviceId.make("device-test") },
      type: "task.created",
      taskId: TaskId.make("t_AAAAAAA1"),
      projectId: null,
      title: "Recovery fixture task",
      status: "todo",
      quadrant: null,
      position: "p1",
    }], {
      id: edit.id, kind: "applied", turnId: edit.runId, threadId: "fixture",
      timestamp: 1, digest: edit.digest,
    }, null);

    const crash = spawnSync(process.execPath, ["-e", `
      const {DatabaseSync} = require("node:sqlite");
      const database = new DatabaseSync(process.argv[1]);
      database.exec("BEGIN IMMEDIATE; UPDATE agent_edit SET receipt = 'uncommitted'");
      process.kill(process.pid, "SIGKILL");
    `, path]);
    expect(crash.signal).toBe("SIGKILL");

    const reopened = new DatabaseSync(path);
    try {
      const store = await adapt(reopened);
      expect(await recoverAgentEdit(store, edit.id, async () => null)).toEqual({ state: "pending" });
      expect(await recoverAgentEdit(store, edit.id, async () => ({ id: "wrong", digest: "wrong" })))
        .toEqual({ state: "conflict" });
      const readReceipt = async (id: string) => {
        const receipt = (await readAgentJournal(null)).find(record =>
          record.id === id && record.kind === "applied",
        );
        return receipt && typeof receipt.digest === "string"
          ? { id: receipt.id, digest: receipt.digest }
          : null;
      };
      expect(await recoverAgentEdit(store, edit.id, readReceipt))
        .toEqual({ state: "applied", receipt: edit.id });
      expect(await recoverAgentEdit(store, edit.id, readReceipt))
        .toEqual({ state: "applied", receipt: edit.id });
      expect(await recoverAgentEdit(store, edit.id, async () => null)).toEqual({ state: "conflict" });
      expect(await readAgentJournal(null)).toHaveLength(1);
      expect(readFileSync(join(fixture.workspace, "tasks/t_AAAAAAA1.md"), "utf8"))
        .toContain("Recovery fixture task");
    } finally {
      reopened.close();
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

it("leaves prior state intact when SQLite cannot allocate more pages", async () => {
  const directory = mkdtempSync(join(tmpdir(), "yatma-agent-full-"));
  const database = new DatabaseSync(join(directory, "runs.db"));
  try {
    const store = await adapt(database);
    await store.start("run");
    const previous = { id: "first", runId: "run", digest: "first-digest", targetRevision: "old" };
    await store.stageEdit(previous, 1);
    await store.recordReceipt(previous.id, previous.digest, "verified");
    const pages = database.prepare("PRAGMA page_count").get()?.page_count;
    if (typeof pages !== "number") throw Error("Missing SQLite page count");
    database.exec(`PRAGMA max_page_count = ${pages}`);
    await expect(store.stageEdit({ ...previous, id: "large", digest: "x".repeat(16000) }, 1))
      .rejects.toThrow(/database or disk is full/i);
    expect(await store.getEdit(previous.id)).toEqual({ ...previous, receipt: "verified" });
    expect(await store.getEdit("large")).toBeNull();
  } finally {
    database.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

it("fences stale attempts and refuses completion while an edit still has no receipt", async () => {
  const directory = mkdtempSync(join(tmpdir(), "yatma-agent-attempt-"));
  const path = join(directory, "runs.db");
  const db = new DatabaseSync(path);
  const other = new DatabaseSync(path);
  try {
    const first = await adapt(db);
    const second = await adapt(other);
    await first.start("run");
    const edit = { id: "edit", runId: "run", digest: "digest", targetRevision: "old" };
    await first.stageEdit(edit, 1);
    expect(await first.complete("run", 1)).toBe(false);
    expect(await first.interrupt("run", 1)).toBe(true);
    const winners = await Promise.all([first.resume("run", 1), second.resume("run", 1)]);
    expect(winners.filter(Boolean)).toEqual([{ id: "run", state: "running", attempt: 2 }]);
    await expect(first.stageEdit({ ...edit, id: "late-edit" }, 1)).rejects.toThrow("no longer running");
    expect(await second.getEdit("late-edit")).toBeNull();
    expect(await first.interrupt("run", 1)).toBe(false);
    expect(await first.complete("run", 1)).toBe(false);
    await expect(second.stageEdit({ ...edit, id: "new-edit" }, 2)).rejects.toThrow("conflict");
    const result = await recoverAgentEdit(second, edit.id, async () => ({ id: edit.id, digest: edit.digest }));
    expect(result).toEqual({ state: "applied", receipt: edit.id });
    expect(await second.complete("run", 2)).toBe(true);
    await first.start("run");
    expect(await first.getRun("run")).toEqual({ id: "run", state: "completed", attempt: 2 });
    expect(await second.resume("run", 2)).toBeNull();
  } finally {
    other.close();
    db.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

it("starts provider requests only on the current attempt and releases the lock before their result", async () => {
  const directory = mkdtempSync(join(tmpdir(), "yatma-agent-dispatch-"));
  const db = new DatabaseSync(join(directory, "run.db"));
  try {
    const store = await adapt(db);
    await store.start("run");
    let finish!: (value: string) => void;
    const dispatched = vi.fn(() => new Promise<string>(resolve => { finish = resolve; }));
    const identity = { runId: "run", attempt: 1 };
    const { response } = await beginAgentRequest(store, identity, dispatched);
    expect(await store.interrupt("run", 1)).toBe(true);
    expect(await store.resume("run", 1)).toMatchObject({ attempt: 2 });
    await expect(beginAgentRequest(store, identity, dispatched)).rejects.toThrow("no longer running");
    finish("late reply");
    expect(await response).toBe("late reply");
    expect(await store.complete("run", 1)).toBe(false);
    expect(dispatched).toHaveBeenCalledTimes(1);
  } finally {
    db.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

it("fences the workspace commit across connections and reconciles a replayed receipt", async () => {
  const directory = mkdtempSync(join(tmpdir(), "yatma-agent-commit-"));
  const path = join(directory, "run.db");
  const db = new DatabaseSync(path);
  const other = new DatabaseSync(path);
  try {
    const store = await adapt(db);
    const second = await adapt(other);
    await store.start("run");
    const identity = { runId: "run", attempt: 1 };
    const edit = { ...identity, id: "edit", digest: "digest", targetRevision: "old" };
    await store.stageEdit(edit, 1);
    let receipt: { id: string; digest: string } | null = null;
    other.exec("PRAGMA busy_timeout = 0");
    const workspace = {
      readReceipt: async () => receipt,
      commitEditAndReceipt: vi.fn(async () => {
        await expect(second.interrupt("run", 1)).rejects.toThrow(/locked/i);
        receipt = { id: edit.id, digest: edit.digest };
      }),
    };
    expect(await commitAgentAttemptEdit(store, identity, edit, workspace)).toBe(edit.id);
    expect(await commitAgentAttemptEdit(store, identity, edit, workspace)).toBe(edit.id);
    expect(await second.interrupt("run", 1)).toBe(true);
    await expect(commitAgentAttemptEdit(store, identity, edit, workspace)).rejects.toThrow("no longer running");
    expect(workspace.commitEditAndReceipt).toHaveBeenCalledTimes(1);
  } finally {
    other.close();
    db.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
