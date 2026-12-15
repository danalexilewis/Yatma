import type { ChatId, Event } from "@yatma/core";

/** Recover the most recent change from the ordered account journal, including earlier tool rounds. */
export function latestAgentChange(events: readonly Event[], chatId: ChatId) {
  function belongsToThread(event: Event) {
    return (
      event.by.kind === "agent" &&
      event.by.chatId === chatId &&
      event.type !== "chat.message" &&
      event.type !== "chat.created" &&
      !event.undoes
    );
  }
  const batchId = events.findLast((event) => event.batch && belongsToThread(event))?.batch;
  if (!batchId || events.some((event) => event.undoes === batchId)) return null;
  const changes = events.filter((event) => event.batch === batchId && belongsToThread(event));
  const reasons = new Set(changes.flatMap((event) => (event.reason ? [event.reason] : [])));
  return { batchId, events: changes, reasons: [...reasons].map((label) => ({ label })) };
}
