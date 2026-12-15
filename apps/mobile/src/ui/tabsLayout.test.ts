import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vite-plus/test";

const source = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "../../app/(tabs)/_layout.tsx"),
  "utf8",
);

function screenBlock(name: string) {
  const marker = `name="${name}"`;
  const start = source.indexOf(marker);
  if (start < 0) throw new Error(`missing tab screen ${name}`);
  const rest = source.slice(start);
  const selfClosing = rest.indexOf("/>");
  const nestedClose = rest.indexOf("</Tabs.Screen>");
  const end =
    nestedClose < 0 || (selfClosing >= 0 && selfClosing < nestedClose)
      ? selfClosing + 2
      : nestedClose + "</Tabs.Screen>".length;
  return rest.slice(0, end);
}

it("registers projects, routines, and settings without hiding them from the tab navigator", () => {
  expect(source).toContain("tabBarButton: () => null");
  expect(source).toContain('tabBarItemStyle: { display: "none" }');
  for (const name of ["projects", "contacts", "routines", "settings", "triage"]) {
    const block = screenBlock(name);
    expect(block).toContain("secondaryTab");
    expect(block).not.toMatch(/href:\s*null/);
  }
});

it("shows Today first and hides the root redirect", () => {
  expect(source.match(/<Tabs.Screen\s+name="([^"]+)"/)?.[1]).toBe("today");
  expect(screenBlock("index")).toContain("secondaryTab");
  expect(screenBlock("review")).toContain("secondaryTab");
  expect(screenBlock("chat")).toContain('title: "Conversation"');
  expect(screenBlock("chat")).not.toMatch(/href:\s*null|tabBarButton:|secondaryTab/);
});
