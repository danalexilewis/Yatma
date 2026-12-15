import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync, appendFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { update } from "./managed.mjs";
const binding = { owner: "one", origin: "local", deviceId: "A" };
const taskId = "t_00000001";
const projectId = "p_00000001";
function setup(t) {
  const root = mkdtempSync(join(tmpdir(), "yatma-managed-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}
test("new workspace, external edits, undo, offline outbox, replay and account isolation", (t) => {
  const root = setup(t);
  const path = join(root, "tasks", taskId + ".md");
  update(root, binding, {
    commands: [
      { type: "project.create", projectId, input: { title: "Bike" } },
      { type: "task.create", taskId, input: { title: "Fix" } },
    ],
  });
  appendFileSync(path, "Bring tools");
  assert.equal(update(root, binding).folded.tasks.get(taskId).notes, "Bring tools");
  const move = update(root, binding, {
    commands: [{ type: "task.update", input: { taskId, projectId } }],
  });
  assert.equal(move.folded.tasks.get(taskId).projectId, projectId);
  const state = update(root, binding, { undo: move.batch });
  assert.equal(state.folded.tasks.get(taskId).projectId, null);
  const remote = state.outbox.map((event, i) => ({ ...event, seq: i + 1 }));
  assert.throws(() => update(root, binding, { remote: remote.slice(1) }), /gap/);
  assert.throws(
    () =>
      update(root, binding, { remote }, (point) => {
        if (point === "commit") throw Error("interrupted");
      }),
    /interrupted/,
  );
  assert.equal(update(root, binding, { remote }).outbox.length, 0);
  assert.throws(() => update(root, { ...binding, owner: "two" }), /changed/);
  const other = setup(t);
  const peer = { ...binding, deviceId: "B" };
  assert.deepEqual(update(other, peer, { remote }).folded, update(root, binding).folded);
  appendFileSync(path, " and pump");
  const peerChange = update(other, peer, {
    commands: [{ type: "task.update", input: { taskId, notes: "Peer edit" } }],
  });
  assert.throws(
    () => update(root, binding, { remote: [{ ...peerChange.outbox[0], seq: remote.length + 1 }] }),
    /conflict/,
  );
  assert.match(readFileSync(path, "utf8"), /and pump/);
});

test("scheduled work and a disjoint remote edit survive refresh", (t) => {
  const root = setup(t);
  const date = "2026-12-17";
  const first = update(root, binding, {
    commands: [
      { type: "day.ensure", date, timezone: "Pacific/Auckland" },
      { type: "task.create", taskId, input: { title: "Repair", scheduledDate: date } },
    ],
  });
  assert.ok(first.folded.dayEntries.size > 0);
  const remote = first.outbox.map((event, i) => ({ ...event, seq: i + 1 }));
  update(root, binding, { remote });
  const other = setup(t);
  const peer = { ...binding, deviceId: "B" };
  update(other, peer, { remote });
  const change = update(other, peer, {
    commands: [{ type: "task.update", input: { taskId, title: "New title" } }],
  });
  appendFileSync(join(root, "tasks", taskId + ".md"), "My notes");
  const result = update(root, binding, {
    remote: change.outbox.map((event, i) => ({ ...event, seq: remote.length + i + 1 })),
  });
  assert.equal(result.folded.tasks.get(taskId).title, "New title");
  assert.equal(result.folded.tasks.get(taskId).notes, "My notes");
  assert.deepEqual(update(root, binding).folded, result.folded);
});
