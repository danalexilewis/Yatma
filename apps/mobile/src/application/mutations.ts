import { withBrowserLock } from "../db/webCoordination";
import {
  DeviceId,
  BatchId as BatchIdSchema,
  generateEventId,
  type Actor,
  type BatchCommand,
  type BatchId,
  type Event,
  type FoldedEntities,
  planBatch,
  planUndo,
  stampBatch,
  latestWritesFromEvents,
  type UndoSkip,
  type UndoRevert,
  planProjectConsolidation,
  legacyHeadingProjectId,
  PERSONAL_THREAD_ID,
  closeSession,
  isApprovedMethod,
  formatClosedSummary,
  formatPrioritisationMessage,
  parsePrioritisationMessage,
  type OpenPrioritisationSession,
  type Task,
} from "@yatma/core";
import * as Result from "effect/Result";

import type { HydratedLocalState } from "../db/database";
import { lastSeenAtFromEvents } from "../db/entities";
import { activityBaselineConflict, planActivityTaskCommands } from "./activity";

export type LocalCommandSource =
  | readonly BatchCommand[]
  | ((folded: FoldedEntities) => readonly BatchCommand[]);

export type LocalMutationResult = {
  readonly events: readonly Event[];
  readonly noops: readonly { readonly commandIndex: number; readonly reason: "unchanged" }[];
  readonly folded: FoldedEntities;
};

export type LocalUndoResult = LocalMutationResult & { readonly skipped: readonly UndoSkip[] };

export type LocalMutationFailure = Error & {
  readonly code:
    | "session_changed"
    | "planning_failed"
    | "stamping_failed"
    | "storage_failed"
    | "activity_conflict";
  readonly detail?: unknown;
};

export type LocalMutationWriterDeps = {
  readonly readSnapshot: () => Promise<HydratedLocalState>;
  readonly commitBatch: (events: readonly Event[]) => Promise<FoldedEntities>;
  readonly publish: (folded: FoldedEntities, events: readonly Event[]) => void;
  readonly sessionGeneration: () => number;
  readonly onStorageFailure?: (error: unknown) => void;
  readonly now?: () => string;
};

/** Serializes current snapshot acquisition through durable commit and publication. */
export function createLocalMutationWriter(deps: LocalMutationWriterDeps) {
  let tail: Promise<void> = Promise.resolve();

  async function serialize<A>(operation: () => Promise<A>): Promise<A> {
    const previous = tail;
    let release!: () => void;
    tail = new Promise<void>((resolve) => {
      release = resolve;
    });
    await previous;
    try {
      return await withBrowserLock("yatma:mutation-planning", operation);
    } finally {
      release();
    }
  }

  async function execute(
    source: LocalCommandSource,
    actor: Actor,
    context?: { readonly batchId?: BatchId; readonly undoes?: BatchId },
  ): Promise<LocalMutationResult> {
    const generation = deps.sessionGeneration();
    return serialize(async () => {
      const snapshot = await readCurrentSnapshot(deps, generation);
      const commands = typeof source === "function" ? source(snapshot.folded) : source;
      return executeFromSnapshot(deps, generation, snapshot, commands, actor, context);
    });
  }

  async function executeUndo(
    originalBatchId: BatchId,
    batchEvents: readonly Event[],
    actor: Actor,
    reason: string,
  ): Promise<LocalUndoResult> {
    const generation = deps.sessionGeneration();
    return serialize(async () => {
      const snapshot = await readCurrentSnapshot(deps, generation);
      const undo = planUndo(
        batchEvents,
        snapshot.folded,
        latestWritesFromEvents(snapshot.folded.events),
      );
      const commands = undo.reverts.map((revert) =>
        withUndoReason(commandFromRevert(revert), reason),
      );
      const result = await executeFromSnapshot(deps, generation, snapshot, commands, actor, {
        batchId: BatchIdSchema.make(`undo:${originalBatchId}:${generateEventId()}`),
        undoes: originalBatchId,
      });
      return { ...result, skipped: undo.skipped };
    });
  }

  async function consolidateProjects(actor: Actor): Promise<LocalMutationResult> {
    const generation = deps.sessionGeneration();
    return serialize(async () => {
      const snapshot = await readCurrentSnapshot(deps, generation);
      const commands = planProjectConsolidation(snapshot.folded, legacyHeadingProjectId);
      return executeFromSnapshot(deps, generation, snapshot, commands, actor, {
        batchId: BatchIdSchema.make(`project-migration:${generateEventId()}`),
      });
    });
  }

  async function finishActivity(
    input: {
      readonly messageId: string;
      readonly session: OpenPrioritisationSession | null;
      readonly baseline: readonly Task[];
      readonly tasks: readonly Task[];
      readonly discard: boolean;
      readonly reviewText?: string;
    },
    actor: Actor,
  ): Promise<void> {
    const generation = deps.sessionGeneration();
    await serialize(async () => {
      const snapshot = await readCurrentSnapshot(deps, generation);
      const batchId = BatchIdSchema.make(
        `${input.discard ? "activity-discard" : "activity-finish"}:${input.messageId}`,
      );
      if (snapshot.folded.events.some((event) => event.batch === batchId)) return;
      const chat = snapshot.folded.chats.get(PERSONAL_THREAD_ID);
      const message = chat?.messages.find((entry) => entry.id === input.messageId);
      const parsed = message ? parsePrioritisationMessage(message.text) : null;
      if (input.session) {
        if (parsed?.session?.status === "closed")
          throw mutationFailure(
            "activity_conflict",
            "This activity was closed elsewhere. Review the current result.",
          );
        if (
          parsed?.session?.status !== "open" ||
          JSON.stringify(parsed.session) !== JSON.stringify(input.session)
        ) {
          throw mutationFailure(
            "activity_conflict",
            "This activity changed elsewhere. Review the current decision before saving.",
          );
        }
        if (
          !input.discard &&
          !isApprovedMethod(snapshot.folded.stackPreferences.get("default"), input.session.method)
        )
          throw mutationFailure(
            "activity_conflict",
            "Approval for this activity was withdrawn. Review it before saving.",
          );
      } else if (!input.discard && message) {
        throw mutationFailure("activity_conflict", "This activity message already exists.");
      }

      if (!input.discard) {
        const conflict = activityBaselineConflict(
          input.session,
          input.baseline,
          input.tasks,
          snapshot.folded.tasks,
        );
        if (conflict) throw mutationFailure("activity_conflict", conflict);
      }
      const commands: BatchCommand[] = input.discard
        ? input.session && message
          ? [
              {
                type: "chat.message",
                chatId: PERSONAL_THREAD_ID,
                messageId: input.messageId,
                role: message.role,
                text: "Activity cancelled",
              },
            ]
          : []
        : planActivityTaskCommands(input.session, input.baseline, input.tasks);
      if (!input.discard && input.session && message) {
        const taskPlan = planBatch(snapshot.folded, commands, {
          actor,
          now: (deps.now ?? (() => new Date().toISOString()))(),
        });
        if (Result.isFailure(taskPlan))
          throw mutationFailure("planning_failed", taskPlan.failure.message, taskPlan.failure);
        const closed = closeSession(
          input.session,
          taskPlan.success.finalSnapshot.tasks,
          snapshot.folded.projects,
        );
        commands.push({
          type: "chat.message",
          chatId: PERSONAL_THREAD_ID,
          messageId: input.messageId,
          role: message.role,
          text: formatPrioritisationMessage(formatClosedSummary(closed), closed),
        });
      } else if (!input.discard && input.reviewText) {
        if (!snapshot.folded.chats.has(PERSONAL_THREAD_ID))
          commands.push({
            type: "chat.create",
            chatId: PERSONAL_THREAD_ID,
            input: { projectId: null, title: "My thread" },
          });
        commands.push({
          type: "chat.message",
          chatId: PERSONAL_THREAD_ID,
          messageId: input.messageId,
          role: "system",
          text: input.reviewText,
        });
      }
      if (commands.length === 0) return;
      await executeFromSnapshot(deps, generation, snapshot, commands, actor, { batchId });
    });
  }

  return { execute, executeUndo, serialize, consolidateProjects, finishActivity };
}

function withUndoReason(command: BatchCommand, reason: string): BatchCommand {
  if (!("input" in command)) return command;
  return { ...command, input: { ...command.input, reason: reason.trim() } } as BatchCommand;
}

async function readCurrentSnapshot(
  deps: LocalMutationWriterDeps,
  generation: number,
): Promise<HydratedLocalState> {
  assertGeneration(deps, generation);
  let snapshot: HydratedLocalState;
  try {
    snapshot = await deps.readSnapshot();
  } catch (error) {
    deps.onStorageFailure?.(error);
    throw mutationFailure("storage_failed", "Local storage could not be read", error);
  }
  assertGeneration(deps, generation);
  return snapshot;
}

async function executeFromSnapshot(
  deps: LocalMutationWriterDeps,
  generation: number,
  snapshot: HydratedLocalState,
  commands: readonly BatchCommand[],
  actor: Actor,
  context?: { readonly batchId?: BatchId; readonly undoes?: BatchId },
): Promise<LocalMutationResult> {
  const now = (deps.now ?? (() => new Date().toISOString()))();
  const planned = planBatch(snapshot.folded, commands, { actor, ...context, now });
  if (Result.isFailure(planned)) {
    throw mutationFailure("planning_failed", planned.failure.message, planned.failure);
  }
  if (planned.success.drafts.length === 0) {
    return { events: [], noops: planned.success.noops, folded: snapshot.folded };
  }
  const stamped = stampBatch(planned.success.drafts, {
    observedMaxAt: lastSeenAtFromEvents(snapshot.folded.events),
    now,
    eventIds: planned.success.drafts.map(() => generateEventId()),
  });
  if (Result.isFailure(stamped)) {
    throw mutationFailure("stamping_failed", stamped.failure.message, stamped.failure);
  }
  assertGeneration(deps, generation);
  let folded: FoldedEntities;
  try {
    folded = await deps.commitBatch(stamped.success);
  } catch (error) {
    deps.onStorageFailure?.(error);
    throw mutationFailure("storage_failed", "Local changes could not be saved", error);
  }
  assertGeneration(deps, generation);
  deps.publish(folded, stamped.success);
  return { events: stamped.success, noops: planned.success.noops, folded };
}

function commandFromRevert(revert: UndoRevert): BatchCommand {
  switch (revert.type) {
    case "review.updated":
      return { type: "review.restore", id: revert.itemId, set: revert.set };
    case "dayEntry.updated":
      return { type: "day.update", entryId: revert.entryId, set: revert.set };
    case "stackPreferences.updated":
      return { type: "preferences.update", set: revert.set };
    case "stackTemplate.saved":
      return { type: "template.save", template: revert.template };
    case "workInterval.updated":
      return {
        type: "player.correct",
        intervalId: revert.intervalId,
        seconds: revert.set.correctedSeconds,
      };
    case "task.updated":
      return { type: "task.update", input: { taskId: revert.taskId, ...revert.set } };
    case "project.updated":
      return { type: "project.update", input: { projectId: revert.projectId, ...revert.set } };
    case "page.updated":
      return { type: "page.update", input: { pageId: revert.pageId, ...revert.set } };
    case "chat.updated":
      return { type: "chat.update", input: { chatId: revert.chatId, ...revert.set } };
    case "skill.saved":
      return {
        type: "skill.save",
        skillId: revert.skillId,
        input: {
          name: revert.name,
          description: revert.description,
          body: revert.body,
        },
      };
    case "skill.removed":
      return { type: "skill.remove", skillId: revert.skillId };
  }
}

function assertGeneration(deps: LocalMutationWriterDeps, generation: number): void {
  if (deps.sessionGeneration() !== generation) {
    throw mutationFailure("session_changed", "Local session changed during mutation");
  }
}

function mutationFailure(
  code: LocalMutationFailure["code"],
  message: string,
  detail?: unknown,
): LocalMutationFailure {
  return Object.assign(new Error(message), {
    code,
    ...(detail === undefined ? {} : { detail }),
  });
}

/** Use the current authenticated user as the actor for manual commands. */
export function localUserActor(deviceId: string): Actor {
  return { kind: "user", deviceId: DeviceId.make(deviceId) };
}
