import { checkPath, checkWorkspaceName, type WorkspaceFiles } from "./filesTypes";
import { readFolderHandle } from "./folderHandle.web";
import { documentDirectories, folderSetting, readFolderSetting, withTaskFolder } from "./taskFolder";

/** Open the private journal and attach the selected documents when configured. */
export async function openFiles(name: string): Promise<WorkspaceFiles> {
  const local = await openPrivateFiles(name);
  const setting = await local.read(folderSetting);
  if (setting === null) return local;
  const { uri } = readFolderSetting(setting);
  const handle = await readFolderHandle(uri);
  if (!handle || (await handle.queryPermission({ mode: "readwrite" })) !== "granted")
    throw Error("Reconnect task folder");
  return withTaskFolder(local, selectedFolder(handle));
}

export async function openPrivateFiles(name: string): Promise<WorkspaceFiles> {
  checkWorkspaceName(name);
  const origin = await navigator.storage.getDirectory();
  const workspaces = await origin.getDirectoryHandle("workspaces", { create: true });
  const root = await workspaces.getDirectoryHandle(name, { create: true });

  return directoryFiles(root);
}

function entries(directory: FileSystemDirectoryHandle) {
  // Expo's TS config omits DOM.AsyncIterable.
  return (directory as FileSystemDirectoryHandle & {
    values(): AsyncIterable<FileSystemDirectoryHandle | FileSystemFileHandle>;
  }).values();
}

async function child(root: FileSystemDirectoryHandle, name: string) {
  try {
    return await root.getDirectoryHandle(name);
  } catch (error) {
    if (error instanceof DOMException && error.name === "NotFoundError") return null;
    throw error;
  }
}

/** List only the linked document areas and leave unrelated files untouched. */
export function selectedFolder(root: FileSystemDirectoryHandle) {
  const files = directoryFiles(root, false);
  return {
    async list() {
      const paths: string[] = [];
      for await (const entry of entries(root)) paths.push(entry.name);
      for (const area of documentDirectories) {
        const directory = await child(root, area);
        if (!directory) continue;
        for await (const entry of entries(directory)) paths.push(area + "/" + entry.name);
      }
      return paths;
    },
    async initialize() {
      for (const area of documentDirectories) {
        if (await child(root, area)) throw Error("Folder changed: " + area);
        await root.getDirectoryHandle(area, { create: true });
      }
    },
    read: files.read,
    write: files.write,
  };
}

function directoryFiles(root: FileSystemDirectoryHandle, createParents = true): WorkspaceFiles {
  async function resolve(path: string, create = false) {
    checkPath(path);
    const parts = path.split("/");
    const filename = parts.pop()!;
    let directory = root;
    for (const part of parts) directory = await directory.getDirectoryHandle(part, { create });
    return { directory, filename };
  }

  async function collect(directory: FileSystemDirectoryHandle, prefix: string, paths: string[]) {
    for await (const entry of entries(directory)) {
      const path = prefix + entry.name;
      if (entry.kind === "directory") await collect(entry, path + "/", paths);
      else paths.push(path);
    }
  }

  return {
    async list() {
      const paths: string[] = [];
      await collect(root, "", paths);
      return paths;
    },
    async read(path) {
      try {
        const { directory, filename } = await resolve(path);
        const handle = await directory.getFileHandle(filename);
        const file = await handle.getFile();
        return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
          await file.arrayBuffer(),
        );
      } catch (error) {
        if (error instanceof DOMException && error.name === "NotFoundError") return null;
        throw error;
      }
    },
    async write(path, text) {
      const { directory, filename } = await resolve(path, createParents);
      const handle = await directory.getFileHandle(filename, { create: true });
      if (!text && !(await handle.getFile()).size) return;
      const stream = await handle.createWritable();
      try {
        await stream.write(text);
        await stream.close();
      } catch (error) {
        await stream.abort().catch(() => {});
        throw error;
      }
    },
    async remove(path) {
      const { directory, filename } = await resolve(path);
      await directory.removeEntry(filename);
    },
  };
}
