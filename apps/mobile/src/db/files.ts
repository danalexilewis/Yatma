import { Directory, File, Paths } from "expo-file-system";

import {
  documentDirectories,
  folderSetting,
  readFolderSetting,
  withTaskFolder,
  type FolderLayout,
  type TaskFolder,
} from "./taskFolder";
import { checkPath, checkWorkspaceName, type WorkspaceFiles } from "./filesTypes";

/** Native documents persist across launches, independently for each account. */
export async function openFiles(name: string): Promise<WorkspaceFiles> {
  checkWorkspaceName(name);
  const root = new Directory(Paths.document, "workspaces", name);
  const options = { intermediates: true, idempotent: true };
  root.create(options);

  function collect(directory: Directory, prefix: string, paths: string[]) {
    for (const child of directory.list()) {
      const path = prefix + child.name;
      checkPath(path);
      if (child instanceof Directory) collect(child, path + "/", paths);
      else paths.push(path);
    }
  }

  const local: WorkspaceFiles = {
    async list() {
      const paths: string[] = [];
      collect(root, "", paths);
      return paths;
    },
    async read(path) {
      const file = new File(root, path);
      if (!file.exists) return null;
      return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(await file.bytes());
    },
    async write(path, text) {
      const file = new File(root, path);
      file.parentDirectory.create(options);
      if (!file.exists) file.create();
      if (text || file.size) await file.write(text);
    },
    async remove(path) {
      new File(root, path).delete();
    },
    async move(from, to) {
      const target = new File(root, to);
      target.parentDirectory.create(options);
      await new File(root, from).move(target, { overwrite: false });
    },
  };

  const setting = await local.read(folderSetting);
  if (setting === null) return local;
  const { uri, layout, name: folderName } = readFolderSetting(setting);
  const directory = new Directory(uri);
  try {
    if (directory.uri.startsWith("content:") && !directory.exists)
      throw Error("Folder unavailable");
    directory.list();
  } catch {
    throw Error("Reconnect task folder", { cause: folderName });
  }
  return withTaskFolder(local, selectedFolder(directory, layout), layout);
}

function displayName(entry: Directory | File) {
  return decodeURIComponent(entry.name).split("/").at(-1)!.split(":").at(-1)!;
}

/** Resolve provider-issued child URIs from listings, including Android document providers. */
export function selectedFolder(
  directory: Directory,
  layout: FolderLayout = "workspace",
): TaskFolder {
  function find(parent: Directory, name: string, parentPath: string) {
    const matches = parent.list().filter((entry) => displayName(entry) === name);
    if (matches.length > 1) throw Error("Duplicate linked entry: " + parentPath + name);
    return matches[0];
  }

  function child(name: string) {
    const entry = find(directory, name, "");
    if (entry && !(entry instanceof Directory)) throw Error("Invalid linked directory: " + name);
    return entry;
  }

  function resolve(path: string) {
    if (layout === "legacy") return { directory, name: path, prefix: "" };
    const [area, name] = path.split("/");
    if (
      !area ||
      !documentDirectories.some((directory) => directory === area) ||
      !name ||
      path !== area + "/" + name
    )
      throw Error("Invalid linked document path: " + path);
    return { directory: child(area), name, prefix: area + "/" };
  }

  function findFile(parent: Directory, name: string, prefix: string) {
    const entry = find(parent, name, prefix);
    if (entry instanceof Directory) throw Error("Invalid linked document: " + prefix + name);
    return entry;
  }

  return {
    async list() {
      const entries = directory.list().map(displayName);
      if (layout === "legacy") return entries;
      for (const area of documentDirectories) {
        const parent = child(area);
        if (parent) entries.push(...parent.list().map((entry) => area + "/" + displayName(entry)));
      }
      return entries;
    },
    async initialize() {
      if (layout !== "workspace") return;
      for (const area of documentDirectories) {
        if (child(area)) throw Error("Folder changed: " + area);
        directory.createDirectory(area);
        if (!child(area)) throw Error("Folder verification failed: " + area);
      }
    },
    async read(path) {
      const { directory: parent, name, prefix } = resolve(path);
      if (!parent) return null;
      const file = findFile(parent, name, prefix);
      if (!file) return null;
      return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(await file.bytes());
    },
    async write(path, text) {
      const { directory: parent, name, prefix } = resolve(path);
      if (!parent) throw Error("Missing linked directory: " + prefix);
      const file = findFile(parent, name, prefix) ?? parent.createFile(name, "text/markdown");
      if (displayName(file) !== name) throw Error("Provider changed document name: " + path);
      await file.write(text);
    },
  };
}
