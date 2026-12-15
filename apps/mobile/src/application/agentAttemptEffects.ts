import type { AgentAttempt, AgentEdit, createAgentRunStore } from "../db/agentRunStore";

type Store = Awaited<ReturnType<typeof createAgentRunStore>>;

/**
 * Authorize the start on the current attempt. Return a wrapped response so the
 * SQLite transaction ends after dispatch starts, before network completion.
 * The caller must persist the dispatch intent before calling this boundary.
 */
export function beginAgentRequest<T>(
  store: Store,
  attempt: AgentAttempt,
  dispatch: () => Promise<T>,
) {
  return store.withActiveAttempt(attempt, async () => {
    const response = dispatch();
    // Attach a handler before releasing the lock in case dispatch fails immediately.
    void response.catch(() => undefined);
    return { response };
  });
}

/**
 * Fence the existing workspace mutation writer until its file commit returns.
 * Acquire SQLite before the workspace lock. The callback may not call this store.
 */
export async function commitAgentAttemptEdit(
  store: Store,
  attempt: AgentAttempt,
  edit: AgentEdit,
  workspace: {
    readReceipt: (id: string) => Promise<{ id: string; digest: string } | null>;
    commitEditAndReceipt: () => Promise<void>;
  },
) {
  const receipt = await store.withActiveAttempt(attempt, async readEdit => {
    const staged = await readEdit(edit.id);
    if (!staged || staged.runId !== attempt.runId || staged.runId !== edit.runId ||
        staged.digest !== edit.digest || staged.targetRevision !== edit.targetRevision)
      throw Error("Agent edit is not pending for this attempt");
    const existing = await workspace.readReceipt(edit.id);
    if (existing) {
      if (existing.digest !== edit.digest || (staged.receipt && staged.receipt !== existing.id))
        throw Error("Workspace receipt conflicts with agent edit");
      return existing.id;
    }
    if (staged.receipt) throw Error("Workspace receipt missing for applied edit");
    await workspace.commitEditAndReceipt();
    const committed = await workspace.readReceipt(edit.id);
    if (!committed || committed.digest !== edit.digest)
      throw Error("Workspace edit has no matching receipt");
    return committed.id;
  });
  await store.recordReceipt(edit.id, edit.digest, receipt);
  return receipt;
}
