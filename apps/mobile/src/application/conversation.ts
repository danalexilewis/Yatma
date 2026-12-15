import { railError } from "@eddy-works/never-rest";
import { createLocalClient } from "@eddy-works/never-rest/local";
import { conversationContract } from "@yatma/contracts/conversation";
import { err, ok } from "neverthrow";

import { appendAgentJournalRecord, readAgentJournal } from "../db/database";

type Attempt = { threadId: string; messageId: string; turnId: string };

/** Bind journal operations to the workspace that opened the conversation. */
export function localConversation(accountId: string | null) {
  function unavailable() {
    return err(railError("storage_unavailable", "The conversation journal is unavailable."));
  }

  async function record(attempt: Attempt, kind: string) {
    try {
      await appendAgentJournalRecord({
        ...attempt, id: attempt.turnId + ":" + kind, timestamp: Date.now(), kind,
      }, accountId);
      return ok(attempt);
    } catch {
      return unavailable();
    }
  }

  return createLocalClient(conversationContract, {
    start: ({ body }) => record(body, "started"),
    settle: ({ body: { outcome, ...attempt } }) => record(attempt, outcome),
    async recover({ query }) {
      try {
        const records = await readAgentJournal(accountId);
        const thread = records.filter((record) => record.threadId === query.threadId);
        const last = thread.filter(record => record.kind !== "applied").at(-1);
        if (!last || (last.kind !== "started" && last.kind !== "failed") || !last.messageId)
          return ok(null);
        return ok({ threadId: last.threadId, messageId: last.messageId, turnId: last.turnId });
      } catch {
        return unavailable();
      }
    },
  });
}
