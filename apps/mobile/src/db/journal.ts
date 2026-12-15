import { CryptoDigestAlgorithm, digestStringAsync } from "expo-crypto";

import { openFiles } from "./files";
import { checkPath, type WorkspaceFiles } from "./filesTypes";

type Snapshot = Record<string, string>;
type Change = { path: string; prior: string | null; target: string | null };
const prefix = ".yatma/transactions/";
const manifest = prefix + "manifest.json";
const decision = prefix + "commit-";

function digest(text: string) {
  return digestStringAsync(CryptoDigestAlgorithm.SHA256, text);
}

function validate(path: string) {
  checkPath(path);
  if ((path.toLowerCase() + "/").startsWith(prefix)) throw new Error("Reserved workspace path");
}

function parseManifest(text: string): Change[] {
  const data = JSON.parse(text);
  if (data?.version !== 1 || !Array.isArray(data.changes)) throw new Error("Invalid journal");
  const paths = new Set<string>();
  for (const { path, prior, target } of data.changes) {
    validate(path);
    if (
      paths.has(path) ||
      (prior !== null && typeof prior !== "string") ||
      (target !== null && typeof target !== "string")
    )
      throw new Error("Invalid journal change");
    paths.add(path);
  }
  return data.changes;
}

async function snapshot(files: WorkspaceFiles) {
  const result: Snapshot = Object.create(null);
  for (const path of await files.list()) {
    if (path.startsWith(prefix)) continue;
    validate(path);
    const text = await files.read(path);
    if (text === null) throw new Error("File disappeared: " + path);
    result[path] = text;
  }
  return result;
}

function conflict(path: string): never {
  throw new Error("Workspace changed during commit: " + path);
}

async function install(files: WorkspaceFiles, change: Change, index: number) {
  const { path, prior, target } = change;
  const current = await files.read(path);
  const backup = prefix + "prior-" + index;
  const previous = files.move && (files.canMove?.(path) ?? true) ? await files.read(backup) : null;
  if (previous !== null && previous !== prior) conflict(path);
  if (current === target) return;

  if (files.move && (files.canMove?.(path) ?? true)) {
    // Move only to absent destinations. Expo overwrite can delete before renaming.
    if (current !== null) {
      if (current !== prior || previous !== null) conflict(path);
      await files.move(path, backup);
      if ((await files.read(backup)) !== prior) conflict(path);
    } else if (previous !== prior) conflict(path);
    if (target !== null) {
      const temp = prefix + "next-" + index;
      await files.write(temp, target);
      if ((await files.read(temp)) !== target) throw new Error("Incomplete staged file");
      await files.move(temp, path);
    }
    return;
  }

  // OPFS creates a zero-length entry before createWritable().close() publishes bytes.
  const creating = prefix + "create-" + index;
  if (
    current !== prior &&
    !(prior === null && current === "" && (await files.read(creating)) === "")
  )
    conflict(path);
  if (target === null) await files.remove(path);
  else {
    if (prior === null && current === null) await files.write(creating, "");
    await files.write(path, target);
  }
}

function isStaging(path: string) {
  return path === manifest || /^\.yatma\/transactions\/(prior|next|create)-\d+$/.test(path);
}

async function cleanup(files: WorkspaceFiles, paths: string[]) {
  for (const path of paths) if (isStaging(path)) await files.remove(path);
}

async function recover(files: WorkspaceFiles, expectedMarker?: string) {
  const paths = (await files.list()).filter((path) => path.startsWith(prefix));
  if (paths.some((path) => !isStaging(path) && !path.startsWith(decision)))
    throw new Error("Unknown workspace journal entry");
  const markers = paths.filter((path) => path.startsWith(decision));
  if (expectedMarker && !markers.includes(expectedMarker)) throw new Error("Missing commit marker");
  if (!markers.length) return cleanup(files, paths);
  const marker = markers[0]!;
  const text = await files.read(manifest);
  if (
    markers.length !== 1 ||
    text === null ||
    marker !== decision + (await digest(text)) ||
    (await files.read(marker)) !== ""
  )
    throw new Error("Damaged workspace journal");
  const changes = parseManifest(text);
  for (const [index, change] of changes.entries()) await install(files, change, index);
  for (const { path, target } of changes) {
    if ((await files.read(path)) !== target) conflict(path);
  }
  // Once the marker is gone, leftover staging is safe to discard on any later open.
  await files.remove(marker);
  await cleanup(files, await files.list());
}

/** Caller holds the account lock until the resulting snapshot is consumed. */
export async function readWorkspace(name: string): Promise<Snapshot> {
  const files = await openFiles(name);
  await recover(files);
  return snapshot(files);
}

/** Commit a complete desired snapshot under the same lock as the baseline read. */
export async function commitWorkspace(name: string, before: Snapshot, after: Snapshot) {
  const files = await openFiles(name);
  await recover(files);
  const changes: Change[] = [];
  for (const path of new Set([...Object.keys(before), ...Object.keys(after)])) {
    validate(path);
    const prior = Object.hasOwn(before, path) ? before[path]! : null;
    const target = Object.hasOwn(after, path) ? after[path]! : null;
    if (prior !== target) changes.push({ path, prior, target });
  }
  if (!changes.length) return;
  const text = JSON.stringify({ version: 1, changes });
  const marker = decision + (await digest(text));
  await files.write(manifest, text);
  if ((await files.read(manifest)) !== text) throw new Error("Incomplete workspace journal");
  const live = await snapshot(files);
  for (const path of new Set([...Object.keys(before), ...Object.keys(live)])) {
    if (!Object.hasOwn(before, path) || before[path] !== live[path]) conflict(path);
  }
  await files.write(marker, "");
  await recover(files, marker);
}
