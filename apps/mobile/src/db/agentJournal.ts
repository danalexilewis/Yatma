export const agentJournalPath = "agent.jsonl";

type Json = string | number | boolean | null | readonly Json[] | { readonly [key: string]: Json };

export type AgentJournalInput = {
  readonly id: string;
  readonly kind: string;
  readonly timestamp: number;
  readonly threadId: string;
  readonly turnId: string;
  readonly messageId?: string;
  readonly [key: string]: Json | undefined;
};

export type AgentJournalRecord = AgentJournalInput & {
  readonly version: 1;
  readonly ordinal: number;
};

function validInput(value: AgentJournalInput) {
  return value && typeof value === "object" &&
    [value.id, value.kind, value.threadId, value.turnId].every(
      (item) => typeof item === "string" && item.length > 0,
    ) &&
    Number.isSafeInteger(value.timestamp) && value.timestamp >= 0 &&
    (value.messageId === undefined || (typeof value.messageId === "string" && value.messageId.length > 0));
}

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object")
    return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b))
      .map(([key, item]) => [key, canonical(item)]));
  return value;
}

/** Only complete, consecutively numbered records belong to a committed journal. */
export function decodeAgentJournal(text: string | undefined): readonly AgentJournalRecord[] {
  if (!text) return [];
  if (!text.endsWith("\n")) throw Error("Incomplete agent journal");
  const ids = new Set<string>();
  return text.slice(0, -1).split("\n").map((line, index) => {
    const record = JSON.parse(line) as AgentJournalRecord;
    if (!validInput(record) || record.version !== 1 || record.ordinal !== index + 1 || ids.has(record.id))
      throw Error("Invalid agent journal record");
    ids.add(record.id);
    return record;
  });
}

/** Assign the next ordinal under the caller's workspace lock. */
export function stageAgentJournalRecord(text: string | undefined, input: AgentJournalInput) {
  if (!validInput(input)) throw Error("Invalid agent journal input");
  const records = decodeAgentJournal(text);
  const prior = records.find(record => record.id === input.id);
  const record: AgentJournalRecord = { ...input, version: 1, ordinal: prior?.ordinal ?? records.length + 1 };
  if (prior) {
    if (JSON.stringify(canonical(prior)) !== JSON.stringify(canonical(record)))
      throw Error("Agent journal record conflict");
    return { record: prior, text: text!, added: false as const };
  }
  return { record, text: (text ?? "") + JSON.stringify(record) + "\n", added: true as const };
}
