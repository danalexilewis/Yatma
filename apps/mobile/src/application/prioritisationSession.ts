import {
  BatchId,
  PERSONAL_THREAD_ID,
  generateEventId,
  isApprovedMethod,
  planCardDecision,
  planClosePrioritisation,
  planNeedsApproval,
  planOpenPrioritisation,
  resolvedApprovedMethods,
  withApprovedMethod,
  type PrioritisationMethod,
  type TaskId,
} from "@yatma/core";

import type { ThreadCaptureStore } from "./threadCapture";

function approved(store: ThreadCaptureStore) {
  return resolvedApprovedMethods(store.state.folded.stackPreferences.get("default"));
}

/** Local slash or agent-equivalent open. Unapproved methods stay on device as Approve-and-start. */
export async function startPrioritisation(
  store: ThreadCaptureStore,
  input: {
    readonly method: PrioritisationMethod;
    readonly messageId?: string;
    readonly taskIds?: readonly string[];
    readonly perspective?: string;
  },
) {
  const messageId = input.messageId ?? `prioritise_${generateEventId()}`;
  const batchId = BatchId.make(`prioritise:${messageId}`);
  if (!isApprovedMethod(store.state.folded.stackPreferences.get("default"), input.method)) {
    await store.executeLocalCommands(
      planNeedsApproval({
        method: input.method,
        chatId: PERSONAL_THREAD_ID,
        messageId,
        folded: store.state.folded,
      }),
      { batchId },
    );
    return { messageId, kind: "needs_approval" as const };
  }
  const planned = planOpenPrioritisation({
    method: input.method,
    chatId: PERSONAL_THREAD_ID,
    messageId,
    folded: store.state.folded,
    approved: approved(store),
    ...(input.taskIds ? { taskIds: input.taskIds } : {}),
    ...(input.perspective ? { perspective: input.perspective } : {}),
  });
  if (!planned.ok) throw new Error(planned.message);
  if (!planned.taskCount) throw new Error("There are no open tasks to prioritise.");
  if (planned.taskCount < 2 && (input.method === "rank" || input.method === "cards"))
    throw new Error("Add another open task to compare priorities.");
  await store.executeLocalCommands(planned.commands, { batchId });
  return { messageId, kind: "open" as const, taskCount: planned.taskCount };
}

/** Approve the method, then reopen the same message as a live card. */
export async function approveAndStartPrioritisation(
  store: ThreadCaptureStore,
  input: { readonly method: PrioritisationMethod; readonly messageId: string },
) {
  const methods = withApprovedMethod(
    store.state.folded.stackPreferences.get("default"),
    input.method,
  );
  const planned = planOpenPrioritisation({
    method: input.method,
    chatId: PERSONAL_THREAD_ID,
    messageId: input.messageId,
    folded: store.state.folded,
    approved: methods,
  });
  if (!planned.ok) throw new Error(planned.message);
  if (!planned.taskCount) throw new Error("There are no open tasks to prioritise.");
  if (planned.taskCount < 2 && (input.method === "rank" || input.method === "cards"))
    throw new Error("Add another open task to compare priorities.");
  await store.executeLocalCommands(
    [
      { type: "preferences.update", set: { approvedPrioritisationMethods: [...methods] } },
      ...planned.commands,
    ],
    { batchId: BatchId.make(`prioritise-approve:${input.messageId}`) },
  );
  return { messageId: input.messageId };
}

export async function closePrioritisation(
  store: ThreadCaptureStore,
  messageId: string,
) {
  await store.executeLocalCommands(
    planClosePrioritisation({
      chatId: PERSONAL_THREAD_ID,
      messageId,
      folded: store.state.folded,
    }),
    { batchId: BatchId.make(`prioritise-close:${messageId}`) },
  );
}

export async function applyCardPick(
  store: ThreadCaptureStore,
  input: {
    readonly messageId: string;
    readonly winner: TaskId;
    readonly strength: 1 | 2;
  },
) {
  await store.executeLocalCommands(
    planCardDecision({
      chatId: PERSONAL_THREAD_ID,
      messageId: input.messageId,
      folded: store.state.folded,
      winner: input.winner,
      strength: input.strength,
    }),
    { batchId: BatchId.make(`cards:${input.messageId}:${generateEventId()}`) },
  );
}
