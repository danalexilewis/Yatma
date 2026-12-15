/** Generic handoff text; task details are deliberately kept out of the URL. */
export const GROK_BOT_HANDOFF_PROMPT =
  "I want to discuss a task from Yatma. Please ask me to paste the task details and what I would like help with.";

/** Build Grok Bot's documented prompt link without embedding task data. */
export function grokBotHandoffUrl(): string {
  return `grokbot://app/v1/prompt?text=${encodeURIComponent(GROK_BOT_HANDOFF_PROMPT)}`;
}
