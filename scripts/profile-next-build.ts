import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";

import {
  CROCKFORD_BASE32,
  ChatId,
  DeviceId,
  EventId,
  TaskId,
  foldEvents,
  pageThreadMessages,
  parseEventLine,
  selectThreadMessages,
  type Event,
} from "../packages/core/src/index.ts";
import { flattenThreadMessages } from "../apps/mobile/src/features/chat/messageParts.ts";

/** Local CPU measurements exclude filesystem I/O and native rendering. */
function createJournal(messageCount: number): Event[] {
  const actor = { kind: "user" as const, deviceId: DeviceId.make("profile-device") };
  const chatId = ChatId.make("c_00000001");
  const events: Event[] = [];
  let id = 0;
  function envelope(at: string) {
    return { v: 1 as const, by: actor, at, id: EventId.make(String(++id).padStart(26, "0")) };
  }
  function taskId(index: number) {
    let value = index;
    let encoded = "";
    do {
      encoded = CROCKFORD_BASE32[value % 32]! + encoded;
      value = Math.floor(value / 32);
    } while (value);
    return TaskId.make(`t_${encoded.padStart(8, "0")}`);
  }
  const start = "2026-09-01T00:00:00.000Z";
  events.push({
    ...envelope(start),
    type: "chat.created",
    chatId,
    projectId: null,
    title: "Profile thread",
  });
  for (let index = 0; index < 100; index += 1) {
    events.push({
      ...envelope(start),
      type: "task.created",
      taskId: taskId(index),
      projectId: null,
      title: `Task ${index}`,
      notes: "Representative task context",
      status: "todo",
      quadrant: null,
      position: String(index).padStart(4, "0"),
    });
  }
  for (let day = 1; day <= 30; day += 1) {
    const date = `2026-09-${String(day).padStart(2, "0")}`;
    const at = `${date}T08:00:00.000Z`;
    const dayId = JSON.stringify([date, "Pacific/Auckland"]);
    events.push({
      ...envelope(at),
      type: "day.created",
      day: {
        id: dayId,
        date,
        timezone: "Pacific/Auckland",
        assembled: true,
        suppressedBreakOrigins: [],
        createdAt: at,
        updatedAt: at,
      },
    });
    for (let entry = 0; entry < 10; entry += 1) {
      const entryId = JSON.stringify([dayId, taskId(entry)]);
      events.push({
        ...envelope(at),
        type: "dayEntry.created",
        entry: {
          id: entryId,
          dayId,
          kind: "task",
          taskId: taskId(entry),
          title: `Task ${entry}`,
          allocationMinutes: 30,
          position: String(entry).padStart(4, "0"),
          status: "pending",
          origin: "backlog",
          manual: false,
          carryOrder: null,
          preparation: false,
          resumeEntryId: null,
          createdAt: at,
          updatedAt: at,
        },
      });
      for (let run = 0; run < 2; run += 1) {
        const startedAt = `${date}T${String(8 + entry).padStart(2, "0")}:${String(run * 20).padStart(2, "0")}:00.000Z`;
        const endedAt = new Date(Date.parse(startedAt) + 10 * 60 * 1000).toISOString();
        events.push({
          ...envelope(endedAt),
          type: "workInterval.created",
          interval: {
            id: `${entryId}:${run}`,
            entryId,
            dayId,
            deviceId: actor.deviceId,
            startedAt,
            endedAt,
            correctedSeconds: null,
            updatedAt: endedAt,
          },
        });
      }
    }
  }
  for (let index = 0; index < messageCount; index += 1) {
    const at = new Date(Date.parse("2026-10-01T00:00:00.000Z") + index * 60_000).toISOString();
    const text =
      index === messageCount - 1
        ? Array.from(
            { length: 200 },
            (_, occurrence) =>
              `${occurrence + 1}. [Task ${occurrence % 100}](task:${taskId(occurrence % 100)}) — Keep this historical commentary.`,
          ).join("\n")
        : `Message ${index}: historical commentary with [Task ${index % 100}](task:${taskId(index % 100)}).`;
    events.push({
      ...envelope(at),
      type: "chat.message",
      chatId,
      messageId: `message-${index}`,
      role: index % 2 ? "assistant" : "user",
      text,
    });
  }
  return events;
}

function measure<A>(run: () => A) {
  const durations: number[] = [];
  let result!: A;
  for (let sample = 0; sample < 3; sample += 1) {
    const started = performance.now();
    result = run();
    durations.push(performance.now() - started);
  }
  durations.sort((left, right) => left - right);
  return { result, medianMs: Number(durations[1]!.toFixed(3)) };
}

function profile(messageCount: number) {
  const events = createJournal(messageCount);
  const text = JSON.stringify({ version: 1, events, meta: {} });
  const hydration = measure(() => {
    const decoded: Event[] = [];
    for (const event of JSON.parse(text).events) {
      const parsed = parseEventLine(JSON.stringify(event));
      assert.equal(parsed.ok, true, "Invalid event fixture");
      if (parsed.ok) decoded.push(parsed.event);
    }
    return decoded;
  });
  const fold = measure(() => foldEvents(hydration.result));
  const selection = measure(() => selectThreadMessages(fold.result));
  const latest = measure(() => pageThreadMessages(selection.result, [], "latest"));
  const retained = pageThreadMessages(
    selection.result,
    pageThreadMessages(selection.result, latest.result.messages, "older").messages,
    "older",
  );
  const flatten = measure(() => flattenThreadMessages(retained.messages));
  const largeReply = flattenThreadMessages(selection.result.slice(-1));
  assert.equal(latest.result.messages.length, Math.min(50, messageCount));
  assert.equal(retained.messages.length, Math.min(150, messageCount));
  assert.equal(
    largeReply.filter((row) => row.kind === "part" && row.part.kind === "task").length,
    200,
  );
  return {
    messageCount,
    eventCount: events.length,
    journalBytes: events.reduce(
      (bytes, event) => bytes + Buffer.byteLength(JSON.stringify(event)),
      0,
    ),
    dayCount: fold.result.days.size,
    intervalCount: fold.result.workIntervals.size,
    journalReadAndSchemaDecodeMedianMs: hydration.medianMs,
    fullJournalFoldMedianMs: fold.medianMs,
    allMessageSelectionMedianMs: selection.medianMs,
    latestWindowMedianMs: latest.medianMs,
    flattenRetainedWindowMedianMs: flatten.medianMs,
    retainedMessages: retained.messages.length,
    retainedRows: flatten.result.length,
    retainedSerializedBytes: Buffer.byteLength(JSON.stringify(retained.messages)),
    largeReplyRows: largeReply.length,
  };
}

const results = [1000, 5000].map(profile);
console.log(
  JSON.stringify(
    {
      runtime: process.version,
      environment: `${process.platform}/${process.arch}`,
      samplesPerPhase: 3,
      caveats: [
        "Node CPU profile for decoding workspace history and folding events.",
        "Excludes Markdown parsing, filesystem I/O and rendering.",
        "Presentation selection still visits every hydrated message; only the retained window and flattened rows are bounded.",
        "Three samples include JIT and allocation variability; no latency threshold or long-history performance claim is inferred.",
      ],
      results,
    },
    null,
    2,
  ),
);
