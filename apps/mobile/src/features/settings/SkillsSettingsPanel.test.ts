// @vitest-environment happy-dom
import { CREATE_SKILL_NAME, SkillId } from "@yatma/core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { SkillsSettingsPanel } from "./SkillsSettingsPanel";

const harness = vi.hoisted(() => ({
  executeLocalCommands: vi.fn(),
  skill: {
    id: "sk_AAAAAAA1",
    name: "evenings",
    description: "Protects evenings. Use when scheduling.",
    body: "Leave evenings free.",
    createdAt: "2026-12-02T00:00:00.000Z",
    updatedAt: "2026-12-02T00:00:00.000Z",
    lastReason: null,
  },
}));

vi.mock("react-native", () => vi.importActual<typeof import("react-native")>("react-native-web"));
vi.mock("../../state/atoms", () => ({
  useAppStore: () => ({
    state: {
      folded: {
        skills: new Map([[harness.skill.id, harness.skill]]),
      },
    },
    executeLocalCommands: harness.executeLocalCommands,
  }),
}));

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  vi.resetAllMocks();
  harness.executeLocalCommands.mockResolvedValue({
    events: [],
    noops: [],
    folded: { skills: new Map() },
  });
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

function button(label: string): HTMLElement {
  return Array.from(container.querySelectorAll<HTMLElement>('[role="button"]')).find(
    (element) => element.textContent === label,
  )!;
}

async function setField(placeholder: string, value: string) {
  const field = Array.from(container.querySelectorAll("textarea, input")).find(
    (element) => (element as HTMLInputElement).placeholder === placeholder,
  ) as HTMLInputElement | HTMLTextAreaElement;
  const proto =
    field instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  return field;
}

describe("Skills settings", () => {
  it("lists the built-in create-skill row and saved skills", async () => {
    await act(async () => root.render(createElement(SkillsSettingsPanel)));
    expect(container.textContent).toContain(CREATE_SKILL_NAME);
    expect(container.textContent).toContain("evenings");
    expect(container.textContent).toContain("Protects evenings. Use when scheduling.");
  });

  it("caps the body field at 1000 characters and saves through local commands", async () => {
    await act(async () => root.render(createElement(SkillsSettingsPanel)));
    await act(async () => button("New skill").click());
    const body = await setField("Short instruction", "x".repeat(1000));
    expect(body.maxLength).toBe(1000);
    expect(container.textContent).toContain("1000/1000");
    await setField("evenings", "mornings");
    const description = await setField("What it does and when to use it", "Plan ahead. ".repeat(10));
    expect(description).toBeInstanceOf(HTMLTextAreaElement);
    expect(description.maxLength).toBe(120);
    expect(container.textContent).toContain("120/120");
    await setField("What it does and when to use it", "Protects mornings. Use when scheduling.");
    await act(async () => button("Save").click());
    expect(harness.executeLocalCommands).toHaveBeenCalledOnce();
    const commands = harness.executeLocalCommands.mock.calls[0]![0] as ReadonlyArray<{
      readonly type: string;
      readonly skillId: string;
      readonly input: { readonly name: string; readonly body: string };
    }>;
    expect(commands[0]?.type).toBe("skill.save");
    expect(commands[0]?.skillId).toMatch(/^sk_[0-9A-HJKMNP-TV-Z]{8}$/);
    expect(commands[0]?.input).toMatchObject({
      name: "mornings",
      description: "Protects mornings. Use when scheduling.",
      body: "x".repeat(1000),
    });
    expect(() => SkillId.make(commands[0]!.skillId)).not.toThrow();
  });

  it("retains a rejected draft and prevents duplicate or reserved names", async () => {
    await act(async () => root.render(createElement(SkillsSettingsPanel)));
    await act(async () => button("New skill").click());
    await setField("Short instruction", "Keep this text.");
    await setField("What it does and when to use it", "Used after work.");
    for (const [name, message] of [
      ["create-skill", "reserved"],
      ["evenings", "already in use"],
    ] as const) {
      await setField("evenings", name);
      await act(async () => button("Save").click());
      expect(container.textContent).toContain(message);
    }
    expect(harness.executeLocalCommands).not.toHaveBeenCalled();
    harness.executeLocalCommands.mockRejectedValueOnce(new Error("Storage unavailable"));
    await setField("evenings", "workdays");
    await act(async () => button("Save").click());
    expect(container.textContent).toContain("Could not save skill");
    await act(async () => button("Save").click());
    expect(harness.executeLocalCommands.mock.calls[1]?.[0]).toMatchObject([
      { input: { name: "workdays", body: "Keep this text." } },
    ]);
  });
});
