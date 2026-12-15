import * as Schema from "effect/Schema";

/** Exact IDs only. Routing aliases and model variants can change the price. */
export const OpenRouterModel = Schema.Literals(["upstage/solar-mini-4-5", "openai/gpt-4o-mini"]);
export type OpenRouterModel = typeof OpenRouterModel.Type;
export const isOpenRouterModel = Schema.is(OpenRouterModel);
export const DEFAULT_CHAT_MODEL = "openai/gpt-4o-mini" satisfies OpenRouterModel;

/** Maximum USD per million input and output tokens, also shown in Settings. */
export const OPENROUTER_MAX_PRICES = {
  "upstage/solar-mini-4-5": { prompt: 0.01, completion: 0.04 },
  "openai/gpt-4o-mini": { prompt: 0.15, completion: 0.6 },
} as const satisfies Record<OpenRouterModel, { prompt: number; completion: number }>;

/** Recheck at the network boundary, including requests from old clients and stored settings. */
export function openRouterRouting(model: unknown) {
  if (!isOpenRouterModel(model)) throw new Error("Choose a supported model in Settings → AI chat.");
  return { model, provider: { max_price: OPENROUTER_MAX_PRICES[model] } };
}
