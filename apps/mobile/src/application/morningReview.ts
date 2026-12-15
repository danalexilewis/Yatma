import { BatchId, generateEventId, selectMorningSuggestions } from "@yatma/core";

import { useStackPlayer } from "../features/player/PlayerProvider";
import { useAppStore } from "../state/atoms";
import { localPlanningDay } from "./dailyStack";
import {
  planMorningReviewCommands,
  reviewFingerprint,
  type MorningReviewAction,
} from "./morningReviewPolicy";
import { localUserActor } from "./mutations";

export { type MorningReviewAction, type AddPlacement } from "./morningReviewPolicy";

/** Expose one undoable batch for each confirmed set of morning review actions. */
export function useMorningReviewActions(reviewing: boolean) {
  const store = useAppStore();
  const { date, dayId, timezone } = useStackPlayer();
  const { accountId, deviceId, folded } = store.state;
  const all = selectMorningSuggestions(folded, date);
  const suggestions = reviewing
    ? all
    : all.filter(
        (task) =>
          task.signal === "reply" || task.signal === "followUp" || task.signal === "returned",
      );
  const reviewKey = reviewFingerprint(folded, accountId, date, timezone, all);
  const batchPrefix = `morning-review:${dayId}:`;
  const undone = new Set(folded.events.flatMap((event) => (event.undoes ? [event.undoes] : [])));
  const last = folded.events.findLast(
    (event) =>
      event.batch?.startsWith(batchPrefix) &&
      !undone.has(event.batch) &&
      event.by.kind === "user" &&
      event.by.deviceId === deviceId,
  )?.batch;

  async function apply(actions: readonly MorningReviewAction[], expectedReviewKey = reviewKey) {
    if (!actions.length) return;
    const batchId = BatchId.make(batchPrefix + generateEventId());
    const actor = localUserActor(deviceId);
    const startTimer = actions.some(
      (action) => action.kind === "add" && action.placement === "now",
    );
    await store.executeCurrentLocalCommands(
      (snapshot) => {
        const now = new Date();
        const deviceTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
        const currentDate = localPlanningDay(now, deviceTimezone);
        const currentTimezone = snapshot.days.get(dayId)?.timezone ?? deviceTimezone;
        if (
          reviewFingerprint(snapshot, accountId, currentDate, currentTimezone) !== expectedReviewKey
        )
          throw new Error("Today's plan changed. Review the latest list before applying changes.");
        return planMorningReviewCommands(snapshot, actions, {
          date,
          timezone,
          now: now.toISOString(),
          ...(startTimer ? { intervalId: generateEventId() } : {}),
          actor,
        });
      },
      { batchId },
    );
  }

  async function undo() {
    if (!last) return;
    const result = await store.undoBatch(
      last,
      folded.events.filter((event) => event.batch === last),
      "Undo morning review changes",
    );
    if (result.skipped.length) throw new Error("Later edits were kept while undoing this review.");
  }

  return { apply, undo, suggestions, canUndo: last !== undefined, reviewKey };
}
