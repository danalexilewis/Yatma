/** Paths are workspace-relative. Only native hosts can move without overwriting. */
export type WorkspaceFiles = {
  list(): Promise<string[]>;
  read(path: string): Promise<string | null>;
  write(path: string, text: string): Promise<void>;
  remove(path: string): Promise<void>;
  canMove?(path: string): boolean;
  move?(from: string, to: string): Promise<void>;
};

export function checkPath(path: string) {
  for (const part of path.split("/")) {
    if (!/^[A-Za-z0-9_.-]+$/.test(part) || part === "." || part === "..") {
      throw new Error("Unsupported workspace path: " + path);
    }
  }
}

export function checkWorkspaceName(name: string) {
  checkPath(name);
  if (name.includes("/")) throw new Error("Invalid workspace name");
}
