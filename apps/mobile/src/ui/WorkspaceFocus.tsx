import type { ReactElement } from "react";

/** Native navigators manage screen accessibility and the software keyboard. */
export function workspaceScene({ children }: { children: ReactElement }) {
  return children;
}

export function WorkspaceFocus(_props: { pathname: string }) {
  return null;
}

export function focusWorkspace() {}
