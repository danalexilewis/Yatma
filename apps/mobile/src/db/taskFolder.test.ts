import { expect, it, vi } from "vite-plus/test";
import {
  editableFiles,
  folderSetting,
  mirrorTasks,
  seedFolder,
  verifyFolderMirrors,
  withTaskFolder,
  type TaskFolder,
} from "./taskFolder";

const task = "tasks/t_00000001.md";
const unassigned = "tasks/t_00000002.md";
const projectA = "projects/p_00000001.md";
const projectB = "projects/p_00000002.md";
const setting = JSON.stringify({ uri: "file:///workspace", layout: "workspace" });

function folder() {
  const data = new Map<string, string>();
  const target: TaskFolder = {
    list: async () => [...data.keys()],
    read: async (name) => data.get(name) ?? null,
    write: async (name, text) => {
      data.set(name, text);
    },
  };
  return { data, target };
}

function privateDisk() {
  return {
    list: async () => [".yatma/state.json"],
    read: async () => "private",
    write: vi.fn(),
    remove: vi.fn(),
    move: vi.fn(),
  };
}

it("seeds two projects and assigned and unassigned tasks, keeping other documents private", async () => {
  const { data, target } = folder();
  const working = {
    [projectA]: "one",
    [projectB]: "two",
    [task]: "projectId: p_00000001",
    [unassigned]: "projectId: null",
  };
  await seedFolder(target, {
    ...working,
    ".yatma/state.json": "private",
    "pages/page.md": "private",
  });
  expect(Object.fromEntries(data)).toEqual(working);
  await expect(seedFolder(target, { [projectA]: "replacement" })).rejects.toThrow(/empty/);
  expect(data.get(projectA)).toBe("one");
});

it("reopens linked edits by canonical path and protects provider documents from deletion and move", async () => {
  const { data, target } = folder();
  data.set("other.md", "leave");
  data.set(task, "assigned");
  data.set(unassigned, "unassigned");
  data.set(projectA, "renamed");
  const disk = privateDisk();
  const files = withTaskFolder(disk, target);
  await files.write("linked/" + projectB, "second");
  expect(await files.list()).toEqual([
    ".yatma/state.json",
    ...[task, unassigned, projectA, projectB].map((path) => "linked/" + path),
  ]);
  expect(await files.read("linked/" + projectA)).toBe("renamed");
  expect(files.canMove?.("linked/" + task)).toBe(false);
  expect(() => files.move?.(task, "linked/" + task)).toThrow();
  expect(() => files.remove("linked/" + projectB)).toThrow();
  expect(() => files.write("linked/other.md", "no")).toThrow();
  expect(data.get("other.md")).toBe("leave");
});

it("rejects provider conflict copies and duplicate listed names without writing files", async () => {
  const disk = privateDisk();
  const { target, data } = folder();
  data.set(projectA, "original");
  const conflict = "projects/p_00000001 (conflicted copy).md";
  data.set(conflict, "copy");
  await expect(withTaskFolder(disk, target).list()).rejects.toThrow(conflict);
  expect(data.get(projectA)).toBe("original");
  expect(data.get(conflict)).toBe("copy");
  const duplicate = { ...target, list: async () => [projectA, projectA] };
  await expect(withTaskFolder(disk, duplicate).list()).rejects.toThrow(projectA);
});

it("uses linked bytes, leaves missing files visible and refuses to disconnect when copies differ", () => {
  const files = {
    [folderSetting]: setting,
    [task]: "projectId: p_00000001",
    [projectA]: "stale",
    ["linked/" + projectA]: "renamed",
    ["linked/" + task]: "projectId: p_00000002",
    [projectB]: "missing from provider",
  };
  const working = editableFiles(files);
  expect(working[projectA]).toBe("renamed");
  expect(working[task]).toBe("projectId: p_00000002");
  expect(working[projectB]).toBeUndefined();
  expect(() => verifyFolderMirrors(files)).toThrow(task);
  mirrorTasks(working);
  expect(working["linked/" + task]).toBe("projectId: p_00000002");
  expect(working["linked/" + projectB]).toBeUndefined();
  expect(() => verifyFolderMirrors(working)).not.toThrow();
});

it("continues to edit legacy flat links while leaving projects local", async () => {
  const { target, data } = folder();
  const flat = task.slice(6);
  data.set(flat, "edited");
  const files = withTaskFolder(privateDisk(), target, "legacy");
  expect(await files.list()).toContain("linked/" + flat);
  const working = editableFiles({
    [folderSetting]: JSON.stringify({ uri: "file:///legacy" }),
    ["linked/" + flat]: "edited",
    [task]: "old",
    [projectA]: "local",
  });
  expect(working[task]).toBe("edited");
  expect(working[projectA]).toBe("local");
  mirrorTasks(working);
  expect(working["linked/" + projectA]).toBeUndefined();
  expect(working["linked/" + task]).toBeUndefined();
});
