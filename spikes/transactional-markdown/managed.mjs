import { randomUUID } from "node:crypto";
import { isDeepStrictEqual as equal } from "node:util";
import {
  foldEvents,
  generateEventId,
  parseEventLine,
  planBatch,
  stampBatch,
  planUndo,
  latestWritesFromEvents,
} from "../../packages/core/src/index.ts";
import { transact } from "./workspace.mjs";

function unwrap(result) {
  if (result.failure) throw Error(JSON.stringify(result.failure));
  return result.success;
}

const editable = new Set([
  "title",
  "notes",
  "projectId",
  "priority",
  "status",
  "quadrant",
  "todos",
  "scheduledDate",
  "dueDate",
  "estimateMinutes",
  "place",
  "mentalMode",
  "imageUrl",
]);

function edits(records, baseline, incoming) {
  const commands = [];
  for (const record of Object.values(records)) {
    const task = baseline.tasks.get(record.id);
    if (!task) {
      if (record.version !== 1 || incoming.tasks.has(record.id))
        throw Error("New tasks require a unique v1 document");
      const { type, version, id, status, ...input } = record;
      commands.push({ type: "task.create", taskId: id, input });
      if (status !== "todo") commands.push({ type: "task.update", input: { taskId: id, status } });
      continue;
    }
    const before = { ...task, type: "task", version: 2 };
    const input = { taskId: record.id };
    for (const field of new Set([...Object.keys(before), ...Object.keys(record)])) {
      if (equal(before[field], record[field])) continue;
      if (!editable.has(field) || record[field] === undefined)
        throw Error("Protected or omitted field: " + field);
      const latest = incoming.tasks.get(record.id);
      if (
        !latest ||
        latest.deletedAt !== task.deletedAt ||
        (!equal(latest[field], task[field]) && !equal(latest[field], record[field]))
      )
        throw Error("External edit conflict: " + field);
      input[field] = record[field];
    }
    if (Object.keys(input).length > 1) commands.push({ type: "task.update", input });
  }
  return commands;
}

// Local protocol harness. Remote batches are contiguous server echoes, including acknowledgements.
export function update(root, binding, operation = {}, checkpoint) {
  if (!binding.owner || !binding.origin || !binding.deviceId)
    throw Error("Missing workspace identity");
  let result;
  transact(
    root,
    ({ records, revision }, state) => {
      if (state && !equal(binding, state.binding)) throw Error("Workspace changed");
      const history = state?.events ?? [];
      const byId = new Map(history.map((event) => [event.id, event]));
      let cursor = state?.cursor ?? 0;
      for (const raw of operation.remote ?? []) {
        const parsed = parseEventLine(JSON.stringify(raw));
        if (
          !parsed.ok ||
          !equal(parsed.event, raw) ||
          !Number.isSafeInteger(raw.seq) ||
          raw.seq < 1
        )
          throw Error("Invalid remote event");
        const prior = byId.get(raw.id);
        if (prior && !equal({ ...prior, seq: raw.seq }, raw)) throw Error("Event conflict");
        if (raw.seq <= cursor && prior?.seq === raw.seq) continue;
        if (raw.seq !== cursor + 1 || prior?.seq != null) throw Error("Sequence gap or conflict");
        byId.set(raw.id, raw);
        cursor = raw.seq;
      }
      const current = foldEvents([...byId.values()]);
      const external = edits(records, foldEvents(history), current);
      if (external.length && (operation.commands?.length || operation.undo))
        throw Error("Refresh external edits first");
      const commands = [...external, ...(operation.commands ?? [])];
      if (operation.undo) {
        const undo = planUndo(
          current.events.filter((e) => e.batch === operation.undo),
          current,
          latestWritesFromEvents(current.events),
        );
        if (undo.skipped.length) throw Error("Undo conflict");
        for (const revert of undo.reverts) {
          if (revert.type !== "task.updated") throw Error("Only task undo supported in probe");
          commands.push({ type: "task.update", input: { taskId: revert.taskId, ...revert.set } });
        }
      }
      const now = new Date().toISOString();
      const id = randomUUID();
      const plan = unwrap(
        planBatch(current, commands, {
          actor: { kind: "user", deviceId: binding.deviceId },
          now,
          batchId: id,
          undoes: operation.undo,
        }),
      );
      const events = unwrap(
        stampBatch(plan.drafts, {
          now,
          observedMaxAt: current.events.at(-1)?.at,
          eventIds: plan.drafts.map(() => generateEventId()),
        }),
      );
      const folded = foldEvents([...current.events, ...events]);
      result = { folded, cursor, batch: id, outbox: folded.events.filter((e) => e.seq == null) };
      if (state && !events.length && cursor === state.cursor && !external.length) return;
      return {
        id,
        revision,
        records: [...folded.tasks.values()].map((task) => ({ ...task, type: "task", version: 2 })),
        state: { binding, cursor, events: folded.events },
      };
    },
    checkpoint,
  );
  return result;
}
