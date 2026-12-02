export type ChatModelChoice = {
  readonly id: string;
  readonly label: string;
  readonly job: string;
  /** Input / output per million tokens. Null for a saved model outside this list. */
  readonly price: string | null;
  readonly detail: string;
};

/**
 * Curated OpenRouter models. Prices are the published standard rate per
 * million tokens, input then output, as of December 2026.
 */
export const CHAT_MODEL_CHOICES = [
  {
    id: "upstage/solar-mini-4-5",
    label: "Solar Mini 4.5",
    job: "Cheap tries",
    price: "$0.01 / $0.04",
    detail:
      "The cheapest model that can still use task tools. Replies are rougher. $0.01 in and $0.04 out per million tokens.",
  },
  {
    id: "openai/gpt-4o-mini",
    label: "GPT-4o mini",
    job: "Everyday chat",
    price: "$0.15 / $0.60",
    detail: "Everyday chat and task tools. $0.15 in and $0.60 out per million tokens.",
  },
  {
    id: "google/gemini-4-hydrogen",
    label: "Gemini 4 Hydrogen",
    job: "Task decisions",
    price: "$1.50 / $7.50",
    detail: "Decide what to do with a list of tasks. $1.50 in and $7.50 out per million tokens.",
  },
  {
    id: "google/gemini-4-neon",
    label: "Gemini 4 Neon",
    job: "Prose to copy",
    price: "$3 / $15",
    detail: "Reports, summaries, and letters to copy out. $3 in and $15 out per million tokens.",
  },
] as const satisfies readonly ChatModelChoice[];

export const DEFAULT_CHAT_MODEL = "openai/gpt-4o-mini";

/** Label and price note for a saved model. Unknown ids stay visible until the person picks another. */
export function chatModelChoice(id: string): ChatModelChoice {
  const known = CHAT_MODEL_CHOICES.find((choice) => choice.id === id);
  if (known) return known;
  return {
    id,
    label: id,
    job: "Saved model",
    price: null,
    detail: "This saved model is outside the current list. Pick one of the models above to switch.",
  };
}

/** Menu row: name, job, and the input / output price. */
export function chatModelMenuLabel(choice: ChatModelChoice): string {
  const name = `${choice.label} — ${choice.job}`;
  return choice.price ? `${name} — ${choice.price}` : name;
}
