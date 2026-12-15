import { useStackPlayer } from "../features/player/PlayerProvider";
import { localReminderTime } from "./localReminderTime";
import { localPlanningDay } from "./dailyStack";
import { useMorningReviewPreference } from "./morningReviewPreference";

export const morningReviewCutoff = localReminderTime;

/** Derive Home eligibility from the same date and foreground clock as Today. */
export function useMorningReviewClock() {
  const { now, date } = useStackPlayer();
  const { value, error, retry, markComplete, saveBudget } = useMorningReviewPreference();
  const due = Boolean(value?.enabled && !value.completedDates.includes(date) &&
    Date.parse(now) >= morningReviewCutoff(new Date(now), value.time));

  async function finish() {
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    if (localPlanningDay(new Date(), timezone) !== date)
      throw Error("The day changed. Review the current day before finishing.");
    await markComplete(date);
  }

  return {
    ready: value !== null, due, finish, error, retry,
    futureSide: value?.futureSide ?? "right",
    budget: value?.budget?.date === date ? value.budget.minutes : 480,
    setBudget: (minutes: number) => saveBudget(date, minutes),
  };
}
