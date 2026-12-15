export type WorkspaceLayout = "tabs" | "drawer" | "docked" | "popover";

/** Use logical window dimensions so split views and rotated displays adapt without device detection. */
export function workspaceLayout(width: number, height: number): WorkspaceLayout {
  if (width <= 768) return "tabs";
  // Include rotated 16:9 monitors as well as taller 2:1 workspaces.
  if (height >= width * 1.7) return "popover";
  return width < 1000 ? "drawer" : "docked";
}
