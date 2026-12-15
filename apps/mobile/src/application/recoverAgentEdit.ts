import type { createAgentRunStore } from "../db/agentRunStore";

type Store = Awaited<ReturnType<typeof createAgentRunStore>>;

/** Repair SQLite from the authoritative workspace receipt. Recovery never sends or reapplies an edit. */
export async function recoverAgentEdit(
  store: Store,
  id: string,
  readReceipt: (id: string) => Promise<{ id: string; digest: string } | null>,
) {
  const edit = await store.getEdit(id);
  if (!edit) return { state: "unknown" } as const;
  const receipt = await readReceipt(id);
  if (!receipt) return { state: edit.receipt ? "conflict" : "pending" } as const;
  if (receipt.digest !== edit.digest || (edit.receipt && edit.receipt !== receipt.id))
    return { state: "conflict" } as const;
  await store.recordReceipt(id, receipt.digest, receipt.id);
  return { state: "applied", receipt: receipt.id } as const;
}
