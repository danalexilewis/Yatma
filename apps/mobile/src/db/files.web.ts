import { checkWorkspaceName, type WorkspaceFiles } from "./filesTypes";

/** Origin-private storage. The caller holds the workspace Web Lock across all IO. */
export async function openFiles(name: string): Promise<WorkspaceFiles> {
  checkWorkspaceName(name);
  const origin = await navigator.storage.getDirectory();
  const workspaces = await origin.getDirectoryHandle("workspaces", { create: true });
  const root = await workspaces.getDirectoryHandle(name, { create: true });

  async function resolve(path: string, create = false) {
    const parts = path.split("/");
    const filename = parts.pop()!;
    let directory = root;
    for (const part of parts) directory = await directory.getDirectoryHandle(part, { create });
    return { directory, filename };
  }

  async function collect(directory: FileSystemDirectoryHandle, prefix: string, paths: string[]) {
    // Expo's TS config omits DOM.AsyncIterable.
    const entries = directory as FileSystemDirectoryHandle & {
      values(): AsyncIterable<FileSystemDirectoryHandle | FileSystemFileHandle>;
    };
    for await (const entry of entries.values()) {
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
      const { directory, filename } = await resolve(path, true);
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
