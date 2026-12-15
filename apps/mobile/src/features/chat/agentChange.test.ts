import {
  BatchId,
  ChatId,
  DeviceId,
  PERSONAL_THREAD_ID,
  TaskId,
  generateEventId,
  type Event,
} from "@yatma/core";
import { expect, it } from "vite-plus/test";

import { latestAgentChange } from "./agentChange";

function update(reason: string, chatId = PERSONAL_THREAD_ID) {
  return {
    v: 1,
    id: generateEventId(),
    at: "2026-12-15T01:00:00Z",
    type: "task.updated",
    by: { kind: "agent", chatId, model: "test" },
    batch: BatchId.make("batch-1"),
    taskId: TaskId.make("t_AAAAAAAA"),
    set: { title: reason },
    reason,
  } as const satisfies Event;
}

it("recovers every edit and distinct reason from only the current thread", () => {
  const first = update("First edit");
  const again = update("First edit");
  const last = update("Last edit");
  const foreign = update("Foreign", ChatId.make("c_AAAAAAAA"));
  const manual = {
    ...update("Manual"),
    by: { kind: "user" as const, deviceId: DeviceId.make("device-writer") },
  };
  expect(latestAgentChange([first, again, last, manual, foreign], PERSONAL_THREAD_ID)).toEqual({
    batchId: first.batch,
    events: [first, again, last],
    reasons: [{ label: "First edit" }, { label: "Last edit" }],
  });
});

it("does not offer an undone batch again or fall back to an earlier change", () => {
  const latest = update("Last edit");
  const earlier = { ...update("Other"), batch: BatchId.make("earlier") };
  const undo = { ...update("Undo"), batch: BatchId.make("undo"), undoes: latest.batch };
  expect(latestAgentChange([earlier, latest, undo], PERSONAL_THREAD_ID)).toBeNull();
});
