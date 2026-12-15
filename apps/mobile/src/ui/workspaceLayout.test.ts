import { expect, it } from "vite-plus/test";

import { workspaceLayout } from "./workspaceLayout";

it.each([
  [390, 844, "tabs"],
  [768, 1024, "tabs"],
  [769, 1024, "drawer"],
  [834, 1194, "drawer"],
  [999, 1366, "drawer"],
  [1000, 1366, "docked"],
  [1024, 1366, "docked"],
  [1440, 900, "docked"],
  [1080, 1920, "popover"],
  [1280, 2560, "popover"],
] as const)("uses %i × %i workspace navigation: %s", (width, height, expected) => {
  expect(workspaceLayout(width, height)).toBe(expected);
});
