import { createHash, randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import {
  closeSync,
  existsSync,
  fsyncSync,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { parseTask, printTask } from "./codec.mjs";

const hash = (value) => createHash("sha256").update(value).digest("hex");
const key = /^t_[0-9A-HJKMNP-TV-Z]{8}$/;

function flush(path) {
  const fd = openSync(path, "r");
  try {
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
}

function directory(path) {
  if (!existsSync(path)) mkdirSync(path);
  if (!lstatSync(path).isDirectory()) throw Error("Expected real directory: " + path);
}

function read(path) {
  if (!lstatSync(path).isFile()) throw Error("Expected regular file: " + path);
  const bytes = readFileSync(path);
  const text = bytes.toString("utf8");
  if (!Buffer.from(text).equals(bytes)) throw Error("Invalid UTF-8: " + path);
  return text;
}

function replace(path, text) {
  const temp = path + "." + randomUUID() + ".tmp";
  writeFileSync(temp, text, { flag: "wx", mode: 0o600 });
  flush(temp);
  if (read(temp) !== text) throw Error("Staging failed");
  renameSync(temp, path);
}

function scan(tasks) {
  const records = {};
  const hashes = {};
  for (const name of readdirSync(tasks).sort()) {
    if (!name.endsWith(".md")) continue;
    const id = name.slice(0, -3);
    if (!key.test(id)) throw Error("Invalid task path: " + name);
    const text = read(join(tasks, name));
    records[id] = parseTask(text, id);
    hashes[id] = hash(text);
  }
  return { records, hashes, revision: hash(JSON.stringify(hashes)) };
}

// Only callers using this entry point participate in the advisory lock.
export function transact(root, request, checkpoint = () => {}) {
  directory(root);
  const fd = openSync(root, "r");
  try {
    const lock = spawnSync("flock", ["-n", "3"], { stdio: ["ignore", "inherit", "inherit", fd] });
    if (lock.error) throw lock.error;
    if (lock.status !== 0) throw Error("Workspace busy");
    const tasks = join(root, "tasks");
    const journal = join(root, ".yatma");
    directory(tasks);
    directory(journal);
    flush(root);
    const inventory = join(journal, "inventory");
    const pending = join(journal, "pending");
    const receipt = (id) => join(journal, "done-" + id);
    function recover() {
      if (!existsSync(pending)) return;
      const { payload, checksum } = JSON.parse(read(pending));
      if (hash(payload) !== checksum) throw Error("Damaged commit");
      const { version, id, changes, ids, state } = JSON.parse(payload);
      if (version !== 1 || !/^[a-zA-Z0-9_-]{1,80}$/.test(id) || !Array.isArray(changes))
        throw Error("Invalid commit");
      for (const item of changes) {
        if (!key.test(item.id)) throw Error("Bad path");
        parseTask(item.text, item.id);
      }
      for (const [i, item] of changes.entries()) {
        const path = join(tasks, item.id + ".md");
        const current = existsSync(path) ? hash(read(path)) : null;
        if (current === hash(item.text)) continue;
        if (current !== item.before) throw Error("Recovery conflict: " + item.id);
        replace(path, item.text);
        checkpoint("install-" + i);
      }
      flush(tasks);
      for (const item of changes) {
        if (read(join(tasks, item.id + ".md")) !== item.text) throw Error("Verification conflict");
      }
      replace(inventory, JSON.stringify({ ids, state }));
      flush(journal);
      checkpoint("verified");
      renameSync(pending, receipt(id));
      flush(journal);
      checkpoint("receipt");
    }
    recover();
    const snapshot = scan(tasks);
    if (!existsSync(inventory) && readdirSync(journal).some((name) => name.startsWith("done-")))
      throw Error("Missing inventory");
    const previous = existsSync(inventory) ? JSON.parse(read(inventory)) : { ids: [] };
    if (!Array.isArray(previous.ids)) throw Error("Invalid inventory");
    {
      for (const known of previous.ids) {
        if (!Object.hasOwn(snapshot.records, known)) throw Error("Missing task: " + known);
      }
    }
    const managed = typeof request === "function";
    if (managed) request = request(snapshot, previous.state);
    if (!request) return snapshot;
    if (!managed && (previous.state || request.state))
      throw Error("Use the managed workspace writer");
    const { id, revision, records } = request;
    if (typeof id !== "string" || !/^[a-zA-Z0-9_-]{1,80}$/.test(id) || !Array.isArray(records))
      throw Error("Invalid operation");
    const fingerprint = hash(JSON.stringify(request));
    if (existsSync(receipt(id))) {
      const { payload, checksum } = JSON.parse(read(receipt(id)));
      if (hash(payload) !== checksum || JSON.parse(payload).fingerprint !== fingerprint)
        throw Error("Operation ID conflict");
      return snapshot;
    }
    if (revision !== snapshot.revision) throw Error("Workspace changed");
    const seen = new Set();
    const changes = [];
    for (const record of records) {
      if (!key.test(record.id) || seen.has(record.id)) throw Error("Invalid or duplicate ID");
      seen.add(record.id);
      const text = printTask(record);
      parseTask(text, record.id);
      if (JSON.stringify(snapshot.records[record.id]) === JSON.stringify(parseTask(text))) continue;
      changes.push({ id: record.id, before: snapshot.hashes[record.id] ?? null, text });
    }
    const payload = JSON.stringify({
      version: 1,
      id,
      revision,
      fingerprint,
      changes,
      state: request.state,
      ids: [...new Set([...Object.keys(snapshot.records), ...seen])],
    });
    const stage = join(journal, "stage");
    replace(stage, JSON.stringify({ payload, checksum: hash(payload) }));
    flush(journal);
    checkpoint("stage");
    if (scan(tasks).revision !== revision) throw Error("Workspace changed");
    renameSync(stage, pending);
    flush(journal);
    checkpoint("commit");
    recover();
    return scan(tasks);
  } finally {
    closeSync(fd);
  }
}

if (import.meta.main) {
  const [, , root, file] = process.argv;
  console.log(JSON.stringify(transact(root, file ? JSON.parse(read(file)) : undefined), null, 2));
}
