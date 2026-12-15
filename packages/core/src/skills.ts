import type { SkillId } from "./ids.ts";
import type { Skill } from "./schemas.ts";

export const PLAN_TODAY_COMMAND = "/plan-today";
export const PLAN_TODAY_DESCRIPTION = "Review commitments and choose what fits today.";

export const CREATE_SKILL_NAME = "create-skill";
export const SKILL_NAME_MAX = 64;
export const SKILL_DESCRIPTION_MAX = 120;
export const SKILL_BODY_MAX = 1_000;

export const CREATE_SKILL_DESCRIPTION =
  "Interviews the person and saves one reusable skill. Use when they type /create-skill or ask to remember how they work.";

export const CREATE_SKILL_BODY = `Save one reusable skill after the person agrees to the exact text.

Infer what you can. Ask only for the gap: the job, when it should apply, and any wording to keep verbatim.

Draft these three fields:
- name: lowercase letters, numbers, and hyphens; unique; never create-skill
- description: at most 120 characters; third person; what it does and when to use it, including the trigger words. Never "I can" or "you can".
- body: at most 1000 characters; imperative steps; only facts a capable model would not already know; one name for each thing; one default rather than a menu; one concrete example when the output has a required shape. Copy the person's exact wording unchanged.

Read the three fields back. Call save_skill only after they agree. If it rejects the draft, cut explanation and show the shorter draft. Do not invent a preference.`;

/** True when this turn is the built-in create-skill interview. */
export function isCreateSkillTurn(text: string): boolean {
  return /^\/create-skill(?:\s|$)/i.test(text.trim());
}

/** Built-in create-skill instruction injected only on those turns. */
export function createSkillInstruction(): string {
  return `Skill ${CREATE_SKILL_NAME}: ${CREATE_SKILL_DESCRIPTION}\n\n${CREATE_SKILL_BODY}`;
}

/** Find a saved skill by its unique name. */
export function findSkillByName(
  skills: ReadonlyMap<SkillId, Skill>,
  name: string,
): Skill | undefined {
  for (const skill of skills.values()) {
    if (skill.name === name) return skill;
  }
  return undefined;
}

/** Saved skills in name order for settings and the model prompt. */
export function sortedSkills(skills: ReadonlyMap<SkillId, Skill>): Skill[] {
  return [...skills.values()].toSorted(
    (left, right) => left.name.localeCompare(right.name) || left.id.localeCompare(right.id),
  );
}

/** Expand only explicit commands, keeping instructions out of the transcript. */
export function builtInSkillInstruction(text: string): string | undefined {
  if (isCreateSkillTurn(text)) return createSkillInstruction();
  if (text.trim().toLowerCase().split(/\s+/, 1)[0] === PLAN_TODAY_COMMAND)
    return "Skill plan-today: Review new items, existing commitments and important work across projects. Explain tradeoffs and ask about available time before proposing a plan. Wait for approval before changing Today.";
  return undefined;
}
