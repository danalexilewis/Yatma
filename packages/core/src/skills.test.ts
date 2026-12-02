import { describe, expect, it } from "vite-plus/test";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import * as Schema from "effect/Schema";

import { planBatch, stampBatch } from "./batch.ts";
import { buildContext, contextText } from "./buildContext.ts";
import { foldEvents } from "./fold.ts";
import { DeviceId, EventId, SkillId } from "./ids.ts";
import {
  CREATE_SKILL_BODY,
  CREATE_SKILL_DESCRIPTION,
  CREATE_SKILL_NAME,
  SKILL_BODY_MAX,
  SKILL_DESCRIPTION_MAX,
  isCreateSkillTurn,
} from "./skills.ts";
import { SkillBody, SkillDescription, SkillName, type Skill } from "./schemas.ts";
import { latestWritesFromEvents, planUndo } from "./undo.ts";

const actor = { kind: "user" as const, deviceId: DeviceId.make("device-a") };
const empty = {
  projects: new Map(),
  tasks: new Map(),
  pages: new Map(),
  chats: new Map(),
  skills: new Map(),
};

function eventId(n: number): EventId {
  return EventId.make(
    n
      .toString(32)
      .toUpperCase()
      .replaceAll(/[ILOU]/g, "V")
      .padStart(26, "0"),
  );
}

function skillId(n: number): SkillId {
  const alphabet = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  return SkillId.make(`sk_${alphabet[n]!}${"0".repeat(7)}`);
}

function commit(commands: Parameters<typeof planBatch>[1], initial = foldEvents([])) {
  const planned = planBatch(initial, commands, { actor, now: "2026-12-02T00:00:00.000Z" });
  expect(Result.isSuccess(planned)).toBe(true);
  if (Result.isFailure(planned)) return foldEvents([]);
  const stamped = stampBatch(planned.success.drafts, {
    now: "2026-12-02T00:00:00.000Z",
    eventIds: planned.success.drafts.map((_, index) => eventId(initial.events.length + index + 1)),
  });
  expect(Result.isSuccess(stamped)).toBe(true);
  if (Result.isFailure(stamped)) return foldEvents([]);
  return foldEvents([...initial.events, ...stamped.success]);
}

function makeSkill(id: string, name: string, body = "Use this default."): Skill {
  return {
    id: SkillId.make(id),
    name,
    description: "Reminds Yatma how to write replies. Use when drafting.",
    body,
    createdAt: "2026-12-02T00:00:00.000Z",
    updatedAt: "2026-12-02T00:00:00.000Z",
    lastReason: null,
  };
}

describe("skill schemas", () => {
  it("rejects a body over 1000 characters and a reserved or illegal name", () => {
    expect(
      Option.isNone(Schema.decodeUnknownOption(SkillBody)("x".repeat(SKILL_BODY_MAX + 1))),
    ).toBe(true);
    expect(Option.isSome(Schema.decodeUnknownOption(SkillBody)("x".repeat(SKILL_BODY_MAX)))).toBe(
      true,
    );
    expect(Option.isNone(Schema.decodeUnknownOption(SkillName)(CREATE_SKILL_NAME))).toBe(true);
    expect(Option.isNone(Schema.decodeUnknownOption(SkillName)("Hello"))).toBe(true);
    expect(Option.isSome(Schema.decodeUnknownOption(SkillName)("reply-style"))).toBe(true);
    expect(
      Option.isNone(
        Schema.decodeUnknownOption(SkillDescription)("d".repeat(SKILL_DESCRIPTION_MAX + 1)),
      ),
    ).toBe(true);
  });

  it("keeps the built-in create-skill text inside the caps and in skill-authoring form", () => {
    expect(CREATE_SKILL_DESCRIPTION.length).toBeLessThanOrEqual(SKILL_DESCRIPTION_MAX);
    expect(CREATE_SKILL_BODY.length).toBeLessThanOrEqual(SKILL_BODY_MAX);
    expect(CREATE_SKILL_DESCRIPTION).toContain("/create-skill");
    expect(CREATE_SKILL_DESCRIPTION.startsWith("I ")).toBe(false);
    expect(CREATE_SKILL_DESCRIPTION.toLowerCase().startsWith("you ")).toBe(false);
    expect(CREATE_SKILL_BODY).toContain("save_skill");
    expect(CREATE_SKILL_BODY).toContain("verbatim");
    expect(CREATE_SKILL_BODY).toContain("one concrete example");
    expect(isCreateSkillTurn("/create-skill")).toBe(true);
    expect(isCreateSkillTurn("/create-skill keep evenings free")).toBe(true);
    expect(isCreateSkillTurn("/create-skills")).toBe(false);
  });
});

describe("skill commands", () => {
  it("folds save and remove, and accepts a 17th skill", () => {
    const commands = Array.from({ length: 17 }, (_, index) => ({
      type: "skill.save" as const,
      skillId: skillId(index),
      input: {
        name: `skill-${index}`,
        description: "Remembers one preference. Use when planning the day.",
        body: "Keep this short instruction.",
      },
    }));
    const folded = commit(commands);
    expect(folded.skills.size).toBe(17);
    const removed = planBatch(folded, [{ type: "skill.remove", skillId: skillId(0) }], {
      actor,
      now: "2026-12-02T01:00:00.000Z",
    });
    expect(Result.isSuccess(removed)).toBe(true);
  });

  it("rejects a duplicate name on a different id", () => {
    const first = commit([
      {
        type: "skill.save",
        skillId: skillId(0),
        input: {
          name: "evenings",
          description: "Protects evenings. Use when scheduling.",
          body: "Leave evenings free.",
        },
      },
    ]);
    const duplicate = planBatch(
      first,
      [
        {
          type: "skill.save",
          skillId: skillId(1),
          input: {
            name: "evenings",
            description: "Protects evenings. Use when scheduling.",
            body: "Leave evenings free.",
          },
        },
      ],
      { actor },
    );
    expect(Result.isFailure(duplicate)).toBe(true);
    if (Result.isSuccess(duplicate)) return;
    expect(duplicate.failure.code).toBe("entity_conflict");
  });
});

describe("skill undo and context", () => {
  it("undoes a save by removing the created skill", () => {
    const folded = commit([
      {
        type: "skill.save",
        skillId: skillId(0),
        input: {
          name: "evenings",
          description: "Protects evenings. Use when scheduling.",
          body: "Leave evenings free.",
        },
      },
    ]);
    const batch = folded.events.filter((event) => event.type === "skill.saved");
    const undo = planUndo(batch, folded, latestWritesFromEvents(folded.events));
    expect(undo.reverts).toEqual([{ type: "skill.removed", skillId: skillId(0) }]);
  });

  it("restores a deleted skill after JSON reload and preserves later edits", () => {
    const created = commit([
      {
        type: "skill.save",
        skillId: skillId(0),
        input: {
          name: "evenings",
          description: "Protects evenings. Use when scheduling.",
          body: "Leave evenings free.",
        },
      },
    ]);
    const deleted = commit([{ type: "skill.remove", skillId: skillId(0) }], created);
    const reloaded = foldEvents(JSON.parse(JSON.stringify(deleted.events)));
    const removal = reloaded.events.filter((event) => event.type === "skill.removed");
    const undo = planUndo(removal, reloaded, latestWritesFromEvents(reloaded.events));
    expect(undo.reverts).toMatchObject([
      { type: "skill.saved", name: "evenings", body: "Leave evenings free." },
    ]);
    const edited = commit(
      [
        {
          type: "skill.save",
          skillId: skillId(0),
          input: {
            name: "evenings",
            description: "Protects evenings. Use when scheduling.",
            body: "Keep Friday evenings free.",
          },
        },
      ],
      created,
    );
    const preserved = planUndo(created.events, edited, latestWritesFromEvents(edited.events));
    expect(preserved.reverts).toEqual([]);
    expect(preserved.skipped).toMatchObject([{ reason: "changed_since" }]);
    const reused = commit(
      [
        {
          type: "skill.save",
          skillId: skillId(1),
          input: {
            name: "evenings",
            description: "Protects evenings. Use when scheduling.",
            body: "A newer instruction.",
          },
        },
      ],
      deleted,
    );
    expect(planUndo(removal, reused, latestWritesFromEvents(reused.events)).skipped).toMatchObject([
      { field: "name", reason: "changed_since" },
    ]);
  });

  it("keeps every skill body while the workspace budget still trims tasks", () => {
    const skill = makeSkill("sk_AAAAAAA1", "evenings", "Leave evenings free for family.");
    const tasks = new Map(
      Array.from({ length: 20 }, (_, index) => {
        const id = `t_${"ABCDEFGHJKLMNPQRSTVW"[index]!}AAAAAA1`.slice(0, 10);
        return [
          id,
          {
            id,
            projectId: null,
            title: `Task ${index} with a fairly long title for budget pressure`,
            notes: "",
            dueDate: null,
            status: "todo" as const,
            quadrant: null,
            position: String.fromCharCode(97 + index),
            createdAt: "2026-12-02T00:00:00.000Z",
            createdBy: actor,
            updatedAt: "2026-12-02T00:00:00.000Z",
            completedAt: null,
            deletedAt: null,
            lastReason: null,
          },
        ];
      }),
    );
    const context = buildContext({
      today: "2026-12-02",
      projects: new Map(),
      tasks: tasks as never,
      pages: new Map(),
      chats: new Map(),
      skills: new Map([[skill.id, skill]]),
      projectId: null,
      chatId: null,
      tokenBudget: 80,
    });
    const text = contextText(context);
    expect(text).toContain("Leave evenings free for family.");
    expect(text).toContain("## evenings");
    expect(context.trimmed.tasks).toBeGreaterThan(0);
  });
});
