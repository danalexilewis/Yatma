import type { Event } from "@yatma/core";

/** Max event `at` for the local clock. */
export function lastSeenAtFromEvents(events: readonly Event[]): string | null {
  let max: string | null = null;
  for (const event of events) {
    if (max === null || event.at > max) max = event.at;
  }
  return max;
}
