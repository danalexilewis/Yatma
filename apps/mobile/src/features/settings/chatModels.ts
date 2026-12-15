import { OPENROUTER_MAX_PRICES, OpenRouterModel } from "@yatma/core";

const modelLabels = {
  "upstage/solar-mini-4-5": { label: "Solar Mini 4.5", job: "Quick questions" },
  "openai/gpt-4o-mini": { label: "GPT-4o mini", job: "Everyday chat and task tools" },
} as const satisfies Record<OpenRouterModel, { label: string; job: string }>;

/** Display the same ceilings that Yatma sends with every OpenRouter request. */
export const CHAT_MODEL_CHOICES = OpenRouterModel.literals.map((id) => {
  const { prompt, completion } = OPENROUTER_MAX_PRICES[id];
  const { label, job } = modelLabels[id];
  const input = `$${prompt.toFixed(2)}`;
  const output = `$${completion.toFixed(2)}`;
  return {
    id,
    label,
    menuLabel: `${label} — ${input} / ${output}`,
    detail: `${job}. Up to ${input} in and ${output} out per million tokens.`,
  };
});
