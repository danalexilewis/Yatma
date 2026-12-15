import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { parseTask } from "./codec.mjs";
import { transact } from "./workspace.mjs";

const example = parseTask(
  readFileSync(new URL("../../docs/examples/repair-bike.md", import.meta.url), "utf8"),
);
function setup(t, count = 2) {
  const root = mkdtempSync(join(tmpdir(), "yatma-test-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const records = Array.from({ length: count }, (_, i) => ({
    ...example,
    id: "t_" + String(i).padStart(8, "0"),
  }));
  const { revision } = transact(root, { id: "init", revision: transact(root).revision, records });
  const request = {
    id: "batch",
    revision,
    records: records.map((task) => ({ ...task, status: "done" })),
  };
  return { root, request, path: join(root, "tasks", records[0].id + ".md") };
}
function kill(root, request, point) {
  const child = spawnSync(process.execPath, [
    "--input-type=module",
    "-e",
    `
    import { transact } from "${new URL("./workspace.mjs", import.meta.url)}";
    transact(process.argv[1],JSON.parse(process.argv[2]),p=>{if(p===process.argv[3]) process.kill(process.pid,"SIGKILL")})
  `,
    root,
    JSON.stringify(request),
    point,
  ]);
  assert.equal(child.signal, "SIGKILL", child.stderr.toString());
}
for (const point of ["stage", "commit", "install-0", "verified", "receipt"]) {
  test("process death at " + point, (t) => {
    const { root, request } = setup(t, point === "install-0" ? 50 : 2);
    kill(root, request, point);
    if (point === "install-0") kill(root, null, "install-24");
    const state = transact(root);
    assert.deepEqual(transact(root), state);
    for (const task of Object.values(state.records))
      assert.equal(task.status, point === "stage" ? example.status : "done");
    transact(root, request);
    transact(root, request);
    assert.deepEqual(readdirSync(join(root, ".yatma")).sort(), [
      "done-batch",
      "done-init",
      "inventory",
    ]);
  });
}
test("competing process, simulated disk full, external conflict", (t) => {
  const { root, request, path } = setup(t);
  assert.throws(
    () =>
      transact(root, request, (p) => {
        if (p === "stage") assert.equal(spawnSync("flock", ["-n", root, "true"]).status, 1);
        if (p === "commit") throw Error("ENOSPC");
      }),
    /ENOSPC/,
  );
  writeFileSync(path, "editor bytes");
  assert.throws(() => transact(root), /Recovery conflict/);
  assert.equal(readFileSync(path, "utf8"), "editor bytes");
});
test("invalid and missing files stop edits", (t) => {
  const { root, path } = setup(t);
  writeFileSync(path, "bad");
  assert.throws(() => transact(root), /header/);
  unlinkSync(path);
  assert.throws(() => transact(root), /Missing task/);
});
test("damaged decision blocks replay", (t) => {
  const { root, request } = setup(t);
  kill(root, request, "commit");
  writeFileSync(join(root, ".yatma", "pending"), "{}");
  assert.throws(() => transact(root));
});
