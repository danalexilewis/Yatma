import { parseReviewReceipt } from "./taskReview.ts";
import {
  PLAN_TODAY_COMMAND,
  parsePrioritisationMessage,
  parseRefHref,
  splitAssistantReply,
  type ChatDeliverable,
  type EntityRef,
  type PrioritisationSession,
  type ThreadMessage,
} from "@yatma/core";

export type LineBlock = "paragraph" | "h1" | "h2" | "h3" | "bullet" | "ordered" | "quote";
export type InlinePart =
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "ref"; readonly ref: EntityRef };
export type MessagePart =
  | {
      readonly kind: "line";
      readonly index: number;
      readonly block: LineBlock;
      readonly marker: string;
      readonly parts: readonly InlinePart[];
    }
  | {
      readonly kind: "task";
      readonly index: number;
      readonly taskId: string;
      readonly label: string;
      readonly commentary: string;
      readonly prefix: string;
    };
export type TimelineRow =
  | { readonly kind: "heading"; readonly key: string; readonly entry: ThreadMessage }
  | {
      readonly kind: "lines";
      readonly key: string;
      readonly entry: ThreadMessage;
      readonly parts: readonly Extract<MessagePart, { kind: "line" }>[];
    }
  | {
      readonly kind: "part";
      readonly key: string;
      readonly entry: ThreadMessage;
      readonly part: MessagePart;
    }
  | {
      readonly kind: "followups";
      readonly key: string;
      readonly entry: ThreadMessage;
      readonly questions: readonly string[];
    }
  | {
      readonly kind: "deliverable";
      readonly key: string;
      readonly entry: ThreadMessage;
      readonly deliverable: ChatDeliverable;
    }
  | {
      readonly kind: "reviewReceipt";
      readonly key: string;
      readonly entry: ThreadMessage;
    }
  | {
      readonly kind: "prioritise";
      readonly key: string;
      readonly entry: ThreadMessage;
      readonly session: PrioritisationSession;
    };

const LINK = /\[((?:\\.|[^\]\\])*)\]\((task|project|page|chat):([^\s)]+)\)/g;
const TASK_LINE =
  /^(\s*(?:(?:[-*+]|\d+[.)])\s+)?(?:\[[ xX]\]\s+)?)\[((?:\\.|[^\]\\])*)\]\(task:([^\s)]+)\)(?:\s*[—–-]\s*(.*))?\s*$/;

const HEADING = /^(#{1,3})\s+(.+)$/;
const BULLET = /^[-*+]\s+(.+)$/;
const ORDERED = /^(\d+[.)])\s+(.+)$/;
const QUOTE = /^>\s?(.*)$/;

function classifyLine(line: string): {
  readonly block: LineBlock;
  readonly marker: string;
  readonly content: string;
} {
  const heading = HEADING.exec(line);
  if (heading) {
    const level = heading[1]?.length ?? 1;
    const block = level === 1 ? "h1" : level === 2 ? "h2" : "h3";
    return { block, marker: "", content: heading[2] ?? "" };
  }
  const ordered = ORDERED.exec(line);
  if (ordered) return { block: "ordered", marker: ordered[1] ?? "", content: ordered[2] ?? "" };
  const bullet = BULLET.exec(line);
  if (bullet) return { block: "bullet", marker: "", content: bullet[1] ?? "" };
  const quote = QUOTE.exec(line);
  if (quote) return { block: "quote", marker: "", content: quote[1] ?? "" };
  return { block: "paragraph", marker: "", content: line };
}

// Recognize app routes in pasted prose while leaving unrelated URLs and code alone.
const TASK_URL =
  /(^|\s)(?:yatma:\/\/\/?|https?:\/\/[^\s/]+\/|\/)task\/(t_[A-Za-z0-9]+)\/?(?:[?#][^\s]*)?(?=$|\s|[.,!;:)])/g;

function expandTaskLinks(line: string): string[] {
  const parts: string[] = [];
  let cursor = 0;
  for (const match of line.matchAll(TASK_URL)) {
    const id = match[2];
    if (!parseRefHref(`task:${id}`).ok) continue;
    const before = line.slice(cursor, match.index).trimEnd();
    if (before.trim()) parts.push(before);
    parts.push(`[${id}](task:${id})`);
    cursor = match.index + match[0].length;
  }
  if (!cursor) return [line];
  const after = line.slice(cursor).trimStart();
  if (after) parts.push(after);
  return parts;
}

/** Preserves source order, repeated refs, numbering, commentary, invalid IDs and partial streams. */
export function parseMessageParts(text: string): MessagePart[] {
  return text
    .replaceAll("\r\n", "\n")
    .replaceAll("\r", "\n")
    .split("\n")
    .flatMap(expandTaskLinks)
    .map((line, index) => {
      const task = TASK_LINE.exec(line);
      const parsed = task ? parseRefHref(`task:${task[3]}`, task[2] ?? "") : undefined;
      if (task && parsed?.ok && parsed.ref.kind === "task") {
        return {
          kind: "task",
          index,
          taskId: parsed.ref.id,
          label: parsed.ref.label || parsed.ref.id,
          commentary: task[4] ?? "",
          prefix: task[1] ?? "",
        };
      }
      const classified = classifyLine(line);
      return {
        kind: "line",
        index,
        block: classified.block,
        marker: classified.marker,
        parts: parseInlineParts(classified.content),
      };
    });
}

export function parseInlineParts(line: string): InlinePart[] {
  const parts: InlinePart[] = [];
  let cursor = 0;
  for (const match of line.matchAll(LINK)) {
    const offset = match.index;
    if (offset > cursor) parts.push({ kind: "text", text: line.slice(cursor, offset) });
    const parsed = parseRefHref(`${match[2]}:${match[3]}`, match[1] ?? "");
    parts.push(parsed.ok ? { kind: "ref", ref: parsed.ref } : { kind: "text", text: match[0] });
    cursor = offset + match[0].length;
  }
  if (cursor < line.length || parts.length === 0)
    parts.push({ kind: "text", text: line.slice(cursor) });
  return parts;
}

/** Consecutive prose stays one row so line breaks share a bubble. Each task stays its own row. */
function rowsForParts(entry: ThreadMessage, parts: readonly MessagePart[]): TimelineRow[] {
  const rows: TimelineRow[] = [];
  let lines: Extract<MessagePart, { kind: "line" }>[] = [];
  function flushLines() {
    const first = lines[0];
    if (!first) return;
    rows.push({
      kind: "lines",
      key: JSON.stringify([entry.chatId, entry.message.id, "lines", first.index]),
      entry,
      parts: lines,
    });
    lines = [];
  }
  for (const part of parts) {
    if (part.kind === "line") {
      lines.push(part);
      continue;
    }
    flushLines();
    rows.push({
      kind: "part",
      key: JSON.stringify([entry.chatId, entry.message.id, part.index]),
      entry,
      part,
    });
  }
  flushLines();
  return rows;
}

/** Every task occurrence is a separate list row; keys depend only on message identity and position. */
export function flattenThreadMessages(messages: readonly ThreadMessage[]): TimelineRow[] {
  return messages.flatMap((entry) => {
    const reply =
      entry.message.role === "assistant"
        ? splitAssistantReply(entry.message.text)
        : {
            body: entry.message.role === "user" && entry.message.text === PLAN_TODAY_COMMAND
              ? "Plan my day"
              : entry.message.text,
            followups: [] as readonly string[],
          };
    const prioritise = parsePrioritisationMessage(reply.body);
    const rows: TimelineRow[] = [
      {
        kind: "heading",
        key: JSON.stringify([entry.chatId, entry.message.id, "heading"]),
        entry,
      },
    ];
    if (entry.message.role === "system" && parseReviewReceipt(reply.body)) {
      rows.push({
        kind: "reviewReceipt",
        key: JSON.stringify([entry.chatId, entry.message.id, "reviewReceipt"]),
        entry,
      });
    } else if (prioritise.session) {
      rows.push({
        kind: "prioritise",
        key: JSON.stringify([entry.chatId, entry.message.id, "prioritise"]),
        entry,
        session: prioritise.session,
      });
    } else {
      rows.push(...rowsForParts(entry, parseMessageParts(prioritise.body)));
    }
    for (const [index, deliverable] of (entry.message.deliverables ?? []).entries()) {
      rows.push({
        kind: "deliverable",
        key: JSON.stringify([entry.chatId, entry.message.id, "deliverable", deliverable.id, index]),
        entry,
        deliverable,
      });
    }
    if (reply.followups.length > 0) {
      rows.push({
        kind: "followups",
        key: JSON.stringify([entry.chatId, entry.message.id, "followups"]),
        entry,
        questions: reply.followups,
      });
    }
    return rows;
  });
}
