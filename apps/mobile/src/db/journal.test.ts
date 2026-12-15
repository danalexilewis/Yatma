import { createHash } from "node:crypto";
import { expect, it, vi } from "vite-plus/test";

import type { WorkspaceFiles } from "./filesTypes";
import { commitWorkspace, readWorkspace } from "./journal";

vi.mock("./files", () => ({ openFiles: async () => host }));
vi.mock("expo-crypto", () => ({
  CryptoDigestAlgorithm: { SHA256: "sha256" },
  digestStringAsync: async (algorithm: string, text: string) =>
    createHash(algorithm).update(text).digest("hex"),
}));

const before = { "tasks/a.md": "old", "tasks/b.md": "remove", ".yatma/state.json": "1" };
const after = { "tasks/a.md": "new", "tasks/c.md": "add", ".yatma/state.json": "2" };
let host: WorkspaceFiles;

function filesystem(native: boolean, interrupt = Infinity) {
  const disk = new Map(Object.entries(before));
  let count = 0;
  let committed = false;
  function checkpoint(path: string) {
    if (path.includes("commit-")) committed = true;
    if (++count === interrupt) throw new Error("interrupted");
  }
  host = {
    list: async () => [...disk.keys()],
    read: async (path) => disk.get(path) ?? null,
    async write(path, text) {
      if (!disk.has(path)) {
        disk.set(path, "");
        checkpoint(path);
      }
      if (text) {
        disk.set(path, text);
        checkpoint(path);
      }
    },
    async remove(path) {
      expect(disk.delete(path)).toBe(true);
      checkpoint(path);
    },
  };
  if (native) {
    host.move = async (from, to) => {
      expect(disk.has(to)).toBe(false);
      disk.set(to, disk.get(from)!);
      disk.delete(from);
      checkpoint(to);
    };
  }
  return { disk, count: () => count, committed: () => committed };
}

for (const native of [true, false]) {
  it(
    "recovers after each mutation including cleanup on " + (native ? "native" : "web"),
    async () => {
      const complete = filesystem(native);
      await commitWorkspace("test", before, after);
      for (let i = 1; i <= complete.count(); i++) {
        const state = filesystem(native, i);
        await expect(commitWorkspace("test", before, after)).rejects.toThrow("interrupted");
        const expected = state.committed() ? after : before;
        expect(await readWorkspace("test")).toEqual(expected);
        expect(await readWorkspace("test")).toEqual(expected);
        expect(Object.fromEntries(state.disk)).toEqual(expected);
      }
    },
  );
}

it("preserves unexpected bytes before and after the commit decision", async () => {
  for (const interrupt of [Infinity, 3]) {
    const { disk } = filesystem(true, interrupt);
    if (interrupt === 3) {
      await expect(commitWorkspace("test", before, after)).rejects.toThrow("interrupted");
    }
    disk.set("tasks/a.md", "editor");
    await expect(commitWorkspace("test", before, after)).rejects.toThrow("Workspace changed");
    expect(disk.get("tasks/a.md")).toBe("editor");
  }
});

it("blocks damaged decisions and unsafe paths", async () => {
  const { disk } = filesystem(false, 3);
  await expect(commitWorkspace("test", before, { "../x": "bad" })).rejects.toThrow("Unsupported");
  await expect(commitWorkspace("test", before, after)).rejects.toThrow("interrupted");
  disk.set(".yatma/transactions/manifest.json", "{}");
  await expect(readWorkspace("test")).rejects.toThrow("Damaged");
  expect(disk.get("tasks/a.md")).toBe("old");
});

it("resumes after a second interruption during native recovery", async () => {
  const { disk } = filesystem(true, 3);
  await expect(commitWorkspace("test", before, after)).rejects.toThrow("interrupted");
  const move = host.move!;
  host.move = async (from, to) => {
    await move(from, to);
    throw new Error("second interruption");
  };
  await expect(readWorkspace("test")).rejects.toThrow("second interruption");
  expect(disk.has("tasks/a.md")).toBe(false);
  host.move = move;
  expect(await readWorkspace("test")).toEqual(after);
});
