const FOLLOWUPS_FENCE = /```followups[^\n]*\n/i;
const MAX_FOLLOWUPS = 4;

export type AssistantReply = {
  readonly body: string;
  readonly followups: readonly string[];
};

/**
 * How Yatma asks a model to write a chat reply.
 * The visible part is Markdown. Choices go in a closing `followups` fence,
 * one short question per line, and the app renders those as selectable questions.
 */
export const REPLY_OUTPUT_FORMAT = [
  "Write the reply in Markdown. Use short headings, lists, and **bold** for the words that carry the decision.",
  "Cite tasks and projects as markdown refs, for example [Welcome to Yatma](task:t_XXXXXXXX).",
  "When you offer a choice, do not leave it as a paragraph. End the reply with a fenced block tagged followups, one short question per line, at most four, and write nothing after the closing fence.",
  "Example:",
  "```followups",
  "Schedule cook for this afternoon?",
  "Leave the list as it is?",
  "```",
  "Omit the followups block when you are not asking the person to choose.",
].join("\n");

function questionLine(line: string): string {
  return line.replace(/^\s*(?:[-*+]|\d+[.)])\s+/, "").trim();
}

/** Separate the visible Markdown from a completed followups fence. An unfinished fence stays hidden. */
export function splitAssistantReply(text: string): AssistantReply {
  const start = text.search(/```followups\b/i);
  if (start < 0) return { body: text, followups: [] };
  const afterOpen = text.slice(start);
  const opened = FOLLOWUPS_FENCE.exec(afterOpen);
  if (!opened) return { body: text.slice(0, start).trimEnd(), followups: [] };
  const rest = afterOpen.slice(opened[0].length);
  const closeAt = rest.search(/(?:^|\n)```[ \t]*(?:\n|$)/);
  if (closeAt < 0) return { body: text.slice(0, start).trimEnd(), followups: [] };
  const followups = rest
    .slice(0, closeAt)
    .split("\n")
    .map(questionLine)
    .filter((line) => line.length > 0)
    .slice(0, MAX_FOLLOWUPS);
  return { body: text.slice(0, start).trimEnd(), followups };
}
