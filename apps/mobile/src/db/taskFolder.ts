import type { WorkspaceFiles } from "./filesTypes";

export const folderSetting = ".yatma/task-folder.json";
const external = "linked/";
export const documentDirectories = ["projects", "tasks"] as const;
const taskName = /^t_[0-9A-HJKMNP-TV-Z]{8}\.md$/;
const documentPath = /^(?:tasks\/t_|projects\/p_)[0-9A-HJKMNP-TV-Z]{8}\.md$/;
type Snapshot = Record<string, string>;

export type FolderLayout = "legacy" | "workspace";

export type TaskFolder = {
  list(): Promise<string[]>;
  read(name: string): Promise<string | null>;
  write(name: string, text: string): Promise<void>;
  initialize?(): Promise<void>;
};

export function readFolderSetting(text: string) {
  const data = JSON.parse(text);
  if (
    typeof data?.uri !== "string" ||
    !data.uri ||
    (data.layout !== undefined && data.layout !== "workspace")
  )
    throw Error("Invalid task folder");
  const layout: FolderLayout = data.layout ?? "legacy";
  return {
    uri: data.uri as string,
    name: typeof data.name === "string" ? data.name : "Selected folder",
    layout,
  };
}

function providerPath(path: string, layout: FolderLayout): string | null {
  if (layout === "workspace") return documentPath.test(path) ? path : null;
  return path.startsWith("tasks/") && taskName.test(path.slice(6)) ? path.slice(6) : null;
}

function documentFor(name: string, layout: FolderLayout): string | null {
  if (layout === "workspace") return documentPath.test(name) ? name : null;
  return taskName.test(name) ? "tasks/" + name : null;
}

/** Expose only recognized working documents and preserve user-owned files during cleanup. */
export function withTaskFolder(
  local: WorkspaceFiles,
  folder: TaskFolder,
  layout: FolderLayout = "workspace",
): WorkspaceFiles {
  function name(path: string) {
    const filename = path.slice(external.length);
    if (!documentFor(filename, layout)) throw Error("Invalid linked document path: " + path);
    return filename;
  }
  return {
    async list() {
      const paths = await local.list();
      if (paths.some((path) => path.startsWith(external))) throw Error("Reserved workspace folder");
      const linked = new Set<string>();
      for (const file of await folder.list()) {
        if (!documentFor(file, layout)) {
          const match =
            /^((?:tasks\/t_|projects\/p_|t_)[0-9A-HJKMNP-TV-Z]{8})(?=[^0-9A-Za-z])/.exec(file);
          if (match && documentFor(match[1] + ".md", layout))
            throw Error("Possible provider conflict copy: " + file);
          continue;
        }
        if (linked.has(file)) throw Error("Duplicate linked document: " + file);
        linked.add(file);
      }
      return [...paths, ...Array.from(linked, (file) => external + file)];
    },
    read(path) {
      return path.startsWith(external) ? folder.read(name(path)) : local.read(path);
    },
    write(path, text) {
      return path.startsWith(external) ? folder.write(name(path), text) : local.write(path, text);
    },
    remove(path) {
      if (path.startsWith(external)) throw Error("Cannot remove a linked document");
      return local.remove(path);
    },
    move: local.move
      ? (from, to) => {
          if (from.startsWith(external) || to.startsWith(external))
            throw Error("Cannot move a linked document");
          return local.move!(from, to);
        }
      : undefined,
    canMove: (path) => !path.startsWith(external) && (local.canMove?.(path) ?? true),
  };
}

/** The selected folder supplies editable bytes. Missing files require explicit repair. */
export function editableFiles(files: Snapshot): Snapshot {
  const setting = files[folderSetting];
  if (!setting) return files;
  const { layout } = readFolderSetting(setting);
  const input = { ...files };
  for (const path of Object.keys(files)) if (providerPath(path, layout)) delete input[path];
  for (const [path, text] of Object.entries(files)) {
    if (!path.startsWith(external)) continue;
    const document = documentFor(path.slice(external.length), layout);
    if (document) input[document] = text;
  }
  return input;
}

export function mirrorTasks(files: Snapshot) {
  const setting = files[folderSetting];
  if (!setting) return;
  const { layout } = readFolderSetting(setting);
  for (const [path, text] of Object.entries(files)) {
    const name = providerPath(path, layout);
    if (name) files[external + name] = text;
  }
}

export function verifyFolderMirrors(files: Snapshot) {
  const working = editableFiles(files);
  const { layout } = readFolderSetting(files[folderSetting]!);
  for (const path of new Set([...Object.keys(files), ...Object.keys(working)])) {
    if (providerPath(path, layout) && working[path] !== files[path])
      throw Error("Folder changed. Refresh before disconnecting: " + path);
  }
}

/** Seed only a new, empty folder and verify the provider preserved names and text. */
export async function seedFolder(folder: TaskFolder, files: Snapshot, checkAccount = () => {}) {
  if ((await folder.list()).length) throw Error("Choose an empty folder");
  checkAccount();
  await folder.initialize?.();
  const documents = Object.entries(files).filter(([path]) => documentPath.test(path));
  for (const [path, text] of documents) {
    if ((await folder.read(path)) !== null) throw Error("Folder changed: " + path);
    checkAccount();
    await folder.write(path, text);
  }
  const expected = new Set(documents.map(([path]) => path));
  for (const area of documentDirectories) expected.add(area);
  for (const path of await folder.list()) {
    if (!expected.delete(path)) throw Error("Folder changed: " + path);
  }
  for (const [path, text] of documents) {
    if ((await folder.read(path)) !== text) throw Error("Folder verification failed: " + path);
  }
}
