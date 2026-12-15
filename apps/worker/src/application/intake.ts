import {
  BatchId,
  PERSONAL_THREAD_ID,
  reviewItemId,
  type BatchCommand,
  type FoldedEntities,
  type TaskId,
} from "@yatma/core";
import * as Effect from "effect/Effect";

import type { GmailMessage } from "./gmail.ts";
import type { MutationService } from "./mutations.ts";

function confirmedTask(message: GmailMessage, folded: FoldedEntities): TaskId | null {
  if (!message.threadId || !message.internalDate) return null;
  let target: TaskId | null = null;
  const checked = new Set<string>();
  // Only the most recent task assignment counts. A receipt or an undo is not confirmation.
  for (let index = folded.events.length - 1; index >= 0; index--) {
    const event = folded.events[index];
    if (
      event?.type !== "review.updated" ||
      event.set.taskId === undefined ||
      checked.has(event.itemId)
    )
      continue;
    checked.add(event.itemId);
    if (event.by.kind !== "user" || event.undoes || event.prev?.taskId !== null) continue;
    const anchor = folded.reviewItems.get(event.itemId);
    if (
      !anchor?.taskId ||
      anchor.taskId !== event.set.taskId ||
      anchor.source !== "gmail" ||
      anchor.gmailMatched ||
      anchor.disposition === "dismissed" ||
      anchor.gmailThreadId !== message.threadId ||
      !anchor.sourceId.startsWith(`${message.email}:`)
    )
      continue;
    if (
      !anchor.gmailInternalDate ||
      BigInt(message.internalDate) <= BigInt(anchor.gmailInternalDate) ||
      (target && target !== anchor.taskId)
    )
      return null;
    target = anchor.taskId;
  }
  return target && folded.tasks.get(target)?.deletedAt === null ? target : null;
}

/** Import a source and its link or review receipt in the same serialized write. */
export const receiveGmailMessage = Effect.fn("Intake.gmail")(function* (
  message: GmailMessage,
  mutations: MutationService,
  options: { readonly matchThreads: boolean } = { matchThreads: false },
) {
  const sourceId = `${message.email}:${message.id}`;
  const id = reviewItemId("gmail", sourceId);
  return yield* mutations.executeBatch({
    actor: { kind: "agent", chatId: PERSONAL_THREAD_ID, model: "gmail-intake" },
    batchId: BatchId.make(`intake:${id}:${message.historyId}`),
    reason: "Receive Gmail source material",
    commands(folded) {
      const existing = folded.reviewItems.has(id);
      const taskId = !existing && options.matchThreads ? confirmedTask(message, folded) : null;
      const commands: BatchCommand[] = [
        {
          type: "review.receive",
          input: {
            id,
            taskId,
            source: "gmail",
            sourceId,
            sourceRevision: message.historyId,
            ...(message.threadId && message.internalDate
              ? { gmailThreadId: message.threadId, gmailInternalDate: message.internalDate }
              : {}),
            ...(taskId ? { gmailMatched: true } : {}),
            title: message.subject,
            sourceText: `From: ${message.sender}\n${message.snippet}`,
            sourceUrl: `https://mail.google.com/mail/u/?authuser=${encodeURIComponent(message.email)}#inbox/${encodeURIComponent(message.id)}`,
            receivedAt: new Date().toISOString(),
          },
        },
      ];
      if (existing || taskId) return commands;
      if (!folded.chats.has(PERSONAL_THREAD_ID))
        commands.unshift({
          type: "chat.create",
          chatId: PERSONAL_THREAD_ID,
          input: { projectId: null, title: "My thread" },
        });
      commands.push({
        type: "chat.message",
        chatId: PERSONAL_THREAD_ID,
        messageId: `intake:${id}`,
        role: "system",
        text: "A Gmail message is ready in Needs review. Its contents are source material; choose whether it creates work for you.",
      });
      return commands;
    },
  });
});
