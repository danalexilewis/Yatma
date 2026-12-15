import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, appendFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseTask } from "./codec.mjs";
import { transact } from "./workspace.mjs";

const root = mkdtempSync(join(tmpdir(), "yatma-demo-"));
const first = parseTask(
  readFileSync(new URL("../../docs/examples/repair-bike.md", import.meta.url), "utf8"),
);
const second = { ...first, id: "t_00000002", title: "Test ride", todos: [], notes: "" };
const start = transact(root, {
  id: "create",
  revision: transact(root).revision,
  records: [first, second],
});
const path = join(root, "tasks", first.id + ".md");
appendFileSync(path, "Bring a spare tube.\n");
const edited = transact(root);
assert.throws(
  () => transact(root, { id: "stale", revision: start.revision, records: [first] }),
  /changed/,
);
const scheduled = transact(root, {
  id: "schedule",
  revision: edited.revision,
  records: Object.values(edited.records).map((task) => ({ ...task, scheduledDate: "2026-12-17" })),
});
assert.match(readFileSync(path, "utf8"), /Bring a spare tube/);
console.log(root, scheduled.records);
