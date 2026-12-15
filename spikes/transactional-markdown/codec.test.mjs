import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { TaskDocumentStandard } from "../../packages/core/src/taskDocument.ts";
import { parseTask, printTask } from "./codec.mjs";

const example = readFileSync(
  new URL("../../docs/examples/repair-bike.md", import.meta.url),
  "utf8",
);

test("the guide's v1 file stays an interchange subset", () => {
  const task = parseTask(example, "t_00000001");
  assert.equal(task.version, 1);
  assert.equal(task.todos[1].done, false);
  assert.equal(task.notes, "Check the **rear wheel** before Friday's ride.\n");
  assert.deepEqual(parseTask(printTask(task)), task);
  assert.throws(() => parseTask(example, "t_00000002"), /ID mismatch/);
  assert.throws(() => printTask({ ...task, projectId: null }), /projectId/);
});

const full = {
  type: "task",
  version: 2,
  taskCode: "BIK-1",
  id: "t_00000001",
  projectId: "p_00000001",
  title: "🚲: Pōneke #1",
  tags: ["rear", "wheel"],
  notes: "\r\n---\r\n- [x] prose\nこんにちは",
  todos: [{ text: "true", done: true }],
  estimateMinutes: 12.5,
  place: null,
  mentalMode: "focus",
  priority: null,
  scheduledDate: "2028-02-29",
  dueDate: null,
  status: "done",
  quadrant: "do",
  position: "01",
  imageUrl: "https://example.org/bike",
  createdAt: "2026-12-15T01:00:00Z",
  createdBy: { kind: "user", deviceId: "phone" },
  updatedAt: "2026-12-15T05:00:00Z",
  completedAt: "2026-12-15T03:00:00Z",
  deletedAt: "2026-12-15T05:00:00Z",
  lastReason: "Finished",
};

test("v2 preserves full state, omitted keys, explicit null, empty lists and body bytes", () => {
  const text = printTask(full);
  assert.match(text, /scheduledDate: "2028-02-29"/);
  assert.deepEqual(parseTask(text), full);
  const sparse = { ...full, projectId: null, notes: "", todos: [] };
  delete sparse.scheduledDate;
  delete sparse.priority;
  delete sparse.tags;
  const windows = printTask(sparse).replaceAll("\n", "\r\n");
  assert.deepEqual(parseTask(windows), sparse);
  assert.deepEqual(parseTask(windows.trimEnd()), sparse);
});

test("reject malformed, unsupported and lossy inputs before writing", () => {
  for (const [before, after, reason] of [
    ["---", "prefix\n---", /header/],
    ["version: 1", "version: 7", /version/],
    ["version: 1", "version: 1\nnotes: hidden", /notes/],
    ["version: 1", "version: 1\ndueData: null", /dueData/],
    ["version: 1", "version: 1\nversion: 1", /unique/],
    ["done: true", "done: true\n    done: false", /unique/],
    ["done: true", "done: true\n    hidden: false", /hidden/],
    ["2026-12-16", "2026-02-30", /scheduledDate/],
  ]) {
    assert.throws(() => parseTask(example.replace(before, after)), reason);
  }
  assert.throws(() => parseTask(example + "x".repeat(2001)), /notes/);
  assert.throws(() => printTask({ ...full, dueDate: "2025-02-29" }), /dueDate/);
  assert.throws(() => printTask({ ...full, tags: undefined }), /Lossy/);
});

test("Standard Schema reports nested unsupported fields", async () => {
  const result = await TaskDocumentStandard["~standard"].validate({
    ...full,
    createdBy: { ...full.createdBy, secret: true },
  });
  assert.ok(result.issues.some((issue) => issue.path.includes("secret")));
});
