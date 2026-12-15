import { expect, it, vi } from "vite-plus/test";

import { localConversation } from "./conversation";
import { appendAgentJournalRecord, readAgentJournal } from "../db/database";

vi.mock("../db/database", () => ({
  appendAgentJournalRecord: vi.fn(),
  readAgentJournal: vi.fn(),
}));

it("recovers the unfinished attempt after an applied edit without starting another attempt", async () => {
  const attempt = { threadId: "thread", messageId: "message", turnId: "turn" };
  vi.mocked(readAgentJournal).mockResolvedValue([
    { ...attempt, id: "start", kind: "started", version: 1, ordinal: 1, timestamp: 1 },
    { ...attempt, id: "edit", kind: "applied", version: 1, ordinal: 2, timestamp: 2 },
  ]);
  const result = await localConversation(null).recover({ query: { threadId: "thread" } });
  expect(result.isOk() && result.value).toEqual(attempt);
  expect(appendAgentJournalRecord).not.toHaveBeenCalled();
});
