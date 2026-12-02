import * as Result from "effect/Result";

import { DeliverableId, generateShortId } from "./ids.ts";
import type { Chat, ChatDeliverable, ChatMessage } from "./schemas.ts";

export const COPY_DELIVERABLE_EXCERPT = 400;
export const FILE_DELIVERABLE_EXCERPT = 160;
export const MAX_TURN_DELIVERABLES = 5;

export type PresentDeliverableInput = {
  readonly kind: "copy" | "file";
  readonly title: string;
  readonly body: string;
  readonly filename?: string | undefined;
};

export type PresentDeliverableFailure = {
  readonly code: "invalid_body" | "invalid_filename" | "unsupported_kind";
  readonly message: string;
};

/** Trim a stored body for model context without rewriting the snapshot. */
export function excerptDeliverableBody(body: string, limit: number): string {
  const text = body.replace(/\s+/g, " ").trim();
  if (text.length <= limit) return text;
  return `${text.slice(0, Math.max(0, limit - 1)).trimEnd()}…`;
}

/**
 * Accept a model-supplied filename only when it is a safe .md or .txt basename.
 * Path separators and parent segments are rejected rather than rewritten.
 */
export function safeDeliverableFilename(raw: string | undefined): string | undefined {
  if (raw === undefined) return undefined;
  const trimmed = raw.trim();
  if (trimmed.length === 0) return undefined;
  if (/[\\/]/.test(trimmed) || trimmed.includes("..")) return undefined;
  const match = /^([A-Za-z0-9][A-Za-z0-9._-]{0,78})\.(md|txt)$/i.exec(trimmed);
  if (!match) return undefined;
  return `${match[1]}.${match[2]!.toLowerCase()}`;
}

/** Assign an id and reject empty, binary, oversized, or unsafe file payloads. */
export function presentDeliverable(
  input: PresentDeliverableInput,
  id: DeliverableId = DeliverableId.make(generateShortId("d_")),
): Result.Result<ChatDeliverable, PresentDeliverableFailure> {
  if (input.body.includes("\0")) {
    return Result.fail({ code: "invalid_body", message: "Body must be text" });
  }
  if (input.body.trim().length === 0) {
    return Result.fail({ code: "invalid_body", message: "Body cannot be empty" });
  }
  if (input.body.length > 20_000) {
    return Result.fail({ code: "invalid_body", message: "Body is too long" });
  }
  const title = input.title.trim();
  if (title.length === 0 || title.length > 200) {
    return Result.fail({ code: "invalid_body", message: "Title is required" });
  }
  if (input.kind === "copy") {
    return Result.succeed({
      id,
      kind: "copy",
      title,
      body: input.body,
    });
  }
  if (input.kind !== "file") {
    return Result.fail({ code: "unsupported_kind", message: "Kind must be copy or file" });
  }
  const filename = safeDeliverableFilename(input.filename);
  if (!filename) {
    return Result.fail({
      code: "invalid_filename",
      message: "Files need a safe .md or .txt filename with no path",
    });
  }
  return Result.succeed({
    id,
    kind: "file",
    title,
    filename,
    body: input.body,
  });
}

/** Locate a snapshot by id across chats so a later turn can revise it. */
export function findDeliverable(
  chats: Iterable<Chat>,
  id: string,
): ChatDeliverable | undefined {
  for (const chat of chats) {
    for (const message of chat.messages) {
      const match = message.deliverables?.find((item) => item.id === id);
      if (match) return match;
    }
  }
  return undefined;
}

/** Recent-message text plus a bounded excerpt so the full body stays out of every turn. */
export function messageDeliverableContext(message: ChatMessage): string {
  const items = message.deliverables ?? [];
  if (items.length === 0) return message.text;
  const lines = items.map((item) => {
    if (item.kind === "copy") {
      return `[copy ${item.id}] ${item.title}: ${excerptDeliverableBody(item.body, COPY_DELIVERABLE_EXCERPT)}`;
    }
    return `[file ${item.id}] ${item.title} (${item.filename}): ${excerptDeliverableBody(item.body, FILE_DELIVERABLE_EXCERPT)}`;
  });
  return [message.text, ...lines, "Use read_deliverable with the id to retrieve the full body."].join(
    "\n",
  );
}
