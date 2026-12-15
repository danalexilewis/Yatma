import {
  DeviceId,
  ProjectId,
  PageId,
  SkillId,
  TaskId,
  emptyFolded,
  foldEvents,
  planBatch,
  stampBatch,
  generateEventId,
} from "@yatma/core";
import { Result } from "effect";
import { expect, it } from "vite-plus/test";
import { reconcileDocuments, renderDocuments } from "./documents";

const taskId = TaskId.make("t_00000001");
const path = `tasks/${taskId}.md`;
const empty = emptyFolded();
const source = `---
type: task
version: 1
id: ${taskId}
title: Fix bike
status: todo
priority: null
scheduledDate: null
dueDate: null
todos: []
---
# Notes\r\n---\r\n- [ ] prose`;
function setup() {
  const files = { [path]: source, "other.md": "Unrelated" };
  const baseline = foldEvents(reconcileDocuments(files, empty, empty, "A"));
  return { baseline, files: renderDocuments(files, baseline, empty) };
}

it("imports once, preserves body and comments on unchanged v2 tasks", () => {
  const { files, baseline } = setup();
  expect(baseline.tasks.get(taskId)?.notes).toBe("# Notes\r\n---\r\n- [ ] prose");
  expect(files[path]).toContain("version: 2");
  expect(files["other.md"]).toBe("Unrelated");
  files[path] = files[path]!.replace("version: 2", "version: 2 # editor");
  expect(reconcileDocuments(files, baseline, baseline, "A")).toEqual([]);
  expect(renderDocuments(files, baseline, baseline)).toEqual(files);
});

it("merges disjoint edits, deduplicates equal edits and rejects divergent ones", () => {
  const { files, baseline } = setup();
  const peer = { ...files, [path]: files[path]!.replace("Fix bike", "Repair") };
  const remote = foldEvents([
    ...baseline.events,
    ...reconcileDocuments(peer, baseline, baseline, "B"),
  ]);
  expect(reconcileDocuments(peer, baseline, remote, "A")).toEqual([]);
  const edited = { ...files, [path]: files[path] + " edit" };
  const changes = reconcileDocuments(edited, baseline, remote, "A");
  expect(changes).toHaveLength(1);
  const merged = foldEvents([...remote.events, ...changes]);
  expect(merged.tasks.get(taskId)).toMatchObject({
    title: "Repair",
    notes: expect.stringContaining(" edit"),
  });
  expect(
    reconcileDocuments(renderDocuments(edited, merged, baseline), merged, merged, "A"),
  ).toEqual([]);
  files[path] = files[path]!.replace("Fix bike", "Replace");
  expect(() => reconcileDocuments(files, baseline, remote, "A")).toThrow(/conflict/);
});

it("blocks missing, malformed, renamed and protected task edits", () => {
  const { files, baseline } = setup();
  expect(() => reconcileDocuments({}, baseline, baseline, "A")).toThrow(/Missing/);
  for (const text of [
    files[path]!.replace("version: 2", "version: 2\nversion: 2"),
    files[path]!.replace(taskId, "t_00000002"),
    files[path]!.replace("dueDate: null", "dueDate: 2026-02-30"),
    files[path]!.replace("deletedAt: null", 'deletedAt: "2026-02-01T00:00:00.000Z"'),
    files[path]!.replace("dueDate: null", ""),
  ])
    expect(() => reconcileDocuments({ [path]: text }, baseline, baseline, "A")).toThrow();
});

it("renders read-only views and protects external edits to them", () => {
  const now = "2026-01-01T00:00:00.000Z";
  const plan = Result.getOrThrow(
    planBatch(
      empty,
      [
        {
          type: "project.create",
          projectId: ProjectId.make("p_00000001"),
          input: { title: "Bike" },
        },
        {
          type: "page.create",
          pageId: PageId.make("pg_00000001"),
          input: { title: "Work", kind: "page", body: "# Details" },
        },
        {
          type: "skill.save",
          skillId: SkillId.make("sk_00000001"),
          input: { name: "check-bike", description: "Check bike", body: "Inspect frame" },
        },
        { type: "day.ensure", date: "2026-01-01", timezone: "Pacific/Auckland" },
        { type: "task.create", taskId, input: { title: "Repair", scheduledDate: "2026-01-01" } },
      ],
      { now, actor: { kind: "user", deviceId: DeviceId.make("A") } },
    ),
  );
  const baseline = foldEvents(
    Result.getOrThrow(
      stampBatch(plan.drafts, { now, eventIds: plan.drafts.map(() => generateEventId()) }),
    ),
  );
  const files = renderDocuments({}, baseline);
  expect(files["days/2026-01-01.md"]).toContain("Repair");
  expect(files["projects/p_00000001.md"]).toContain("Bike");
  expect(files["pages/pg_00000001.md"]).toContain("# Details");
  expect(files["skills/sk_00000001.md"]).toContain("Inspect frame");
  const removed = renderDocuments(files, { ...baseline, skills: new Map() }, baseline);
  expect(removed["skills/sk_00000001.md"]).toBeUndefined();
  files["pages/pg_00000001.md"] += " edit";
  expect(() => reconcileDocuments(files, baseline, baseline, "A")).toThrow(/read-only/);
});

const projectPath = "projects/p_00000001.md";
const otherProjectPath = "projects/p_00000002.md";

function projectSource(id: string, title: string) {
  return `---\ntype: project\nversion: 1\nid: ${id}\ntitle: ${title}\n---\n# Description`;
}

it("reopens two projects and unassigned tasks, then renames and moves by ID", () => {
  const otherTaskPath = "tasks/t_00000002.md";
  const unassignedPath = "tasks/t_00000003.md";
  const imported = {
    [path]: source,
    [projectPath]: projectSource("p_00000001", "Bike"),
    [otherProjectPath]: projectSource("p_00000002", "Home"),
    [otherTaskPath]: source.replace(taskId, "t_00000002"),
    [unassignedPath]: source.replace(taskId, "t_00000003"),
  };
  let folded = foldEvents(reconcileDocuments(imported, empty, empty, "A"));
  let files = renderDocuments(imported, folded, empty);
  files[path] = files[path]!.replace("projectId: null", 'projectId: "p_00000001"');
  files[otherTaskPath] = files[otherTaskPath]!.replace(
    "projectId: null",
    'projectId: "p_00000002"',
  );
  const assignments = reconcileDocuments(files, folded, folded, "A");
  const assigned = foldEvents([...folded.events, ...assignments]);
  files = renderDocuments(files, assigned, folded);
  folded = foldEvents(assigned.events);
  expect(reconcileDocuments(files, folded, folded, "A")).toEqual([]);
  expect([...folded.tasks.values()].map(({ projectId }) => projectId).sort()).toEqual([
    null,
    "p_00000001",
    "p_00000002",
  ]);

  files[projectPath] = files[projectPath]!.replace('title: "Bike"', 'title: "Bicycles"');
  const renamed = foldEvents([...folded.events, ...reconcileDocuments(files, folded, folded, "A")]);
  expect(renamed.projects.get(ProjectId.make("p_00000001"))).toMatchObject({
    title: "Bicycles",
    description: "# Description",
  });
  expect(renamed.tasks.get(taskId)?.projectId).toBe("p_00000001");
  files = renderDocuments(files, renamed, folded);
  const moved = {
    ...files,
    [path]: files[path]!.replace('projectId: "p_00000001"', 'projectId: "p_00000002"'),
  };
  const result = foldEvents([
    ...renamed.events,
    ...reconcileDocuments(moved, renamed, renamed, "A"),
  ]);
  expect(result.tasks.get(taskId)?.projectId).toBe("p_00000002");
  expect(Object.keys(renderDocuments(moved, result, renamed)).sort()).toEqual(
    Object.keys(files).sort(),
  );
});

it("merges disjoint project edits and rejects conflicts, malformed projects and missing references", () => {
  const imported = {
    [path]: source,
    [projectPath]: projectSource("p_00000001", "Bike"),
  };
  const baseline = foldEvents(reconcileDocuments(imported, empty, empty, "A"));
  const files = renderDocuments(imported, baseline, empty);
  const commented = {
    ...files,
    [projectPath]: files[projectPath]!.replace("version: 1", "version: 1 # editor"),
  };
  expect(reconcileDocuments(commented, baseline, baseline, "A")).toEqual([]);
  expect(renderDocuments(commented, baseline, baseline)).toEqual(commented);

  const renamed = {
    ...files,
    [projectPath]: files[projectPath]!.replace('title: "Bike"', 'title: "Bicycles"'),
  };
  const remote = foldEvents([
    ...baseline.events,
    ...reconcileDocuments(renamed, baseline, baseline, "B"),
  ]);
  expect(reconcileDocuments(renamed, baseline, remote, "A")).toEqual([]);
  const updated = { ...files, [projectPath]: files[projectPath] + "\nDetails" };
  const merged = foldEvents([
    ...remote.events,
    ...reconcileDocuments(updated, baseline, remote, "A"),
  ]);
  expect(merged.projects.get(ProjectId.make("p_00000001"))).toMatchObject({
    title: "Bicycles",
    description: "# Description\nDetails",
  });
  expect(() =>
    reconcileDocuments(
      { ...renamed, [projectPath]: renamed[projectPath].replace("Bicycles", "Cycle") },
      baseline,
      remote,
      "A",
    ),
  ).toThrow(/conflict/);
  for (const text of [
    files[projectPath]!.replace("version: 1", "version: 1\nversion: 1"),
    files[projectPath]!.replace("p_00000001", "p_00000002"),
    files[projectPath]!.replace("targetDate: null", "targetDate: 2026-02-30"),
    files[projectPath]!.replace("archivedAt: null", 'archivedAt: "2026-02-01T00:00:00.000Z"'),
    files[projectPath]!.replace("color: null\n", ""),
  ]) {
    expect(() =>
      reconcileDocuments({ ...files, [projectPath]: text }, baseline, baseline, "A"),
    ).toThrow();
  }
  expect(() => reconcileDocuments({ [path]: files[path]! }, baseline, baseline, "A")).toThrow(
    /Missing project document/,
  );
  const dangling = {
    ...files,
    [path]: files[path]!.replace("projectId: null", 'projectId: "p_00000002"'),
  };
  expect(() => reconcileDocuments(dangling, baseline, baseline, "A")).toThrow(
    /Missing project document: p_00000002/,
  );
  expect(dangling[path]).toContain('projectId: "p_00000002"');
  const supplied = { ...dangling, [otherProjectPath]: projectSource("p_00000002", "Home") };
  const repaired = foldEvents([
    ...baseline.events,
    ...reconcileDocuments(supplied, baseline, baseline, "A"),
  ]);
  expect(repaired.tasks.get(taskId)?.projectId).toBe("p_00000002");
});
