import { useStackPlayer } from "../features/player/PlayerProvider";
import { localPlanningDay } from "./dailyStack";
import { useMorningReviewPreference } from "./morningReviewPreference";

/** Compute the first occurrence on the device's current calendar day. */
export function morningReviewCutoff(now: Date, time: string): number {
  const [hours, minutes] = time.split(":").map(Number) as [number, number];
  const cutoff = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, minutes);
  if (cutoff.getHours() === hours && cutoff.getMinutes() === minutes) return +cutoff;
  // The Date constructor advances a skipped time by the size of the gap.
  // Walk to the gap boundary so 02:30 on a 02:00–03:00 jump starts at 03:00.
  const target = hours * 60 + minutes;
  let previous = new Date(+cutoff - 60_000);
  while (previous.getDate() === now.getDate() &&
    previous.getHours() * 60 + previous.getMinutes() >= target) {
    cutoff.setTime(+previous);
    previous = new Date(+cutoff - 60_000);
  }
  return +cutoff;
}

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
