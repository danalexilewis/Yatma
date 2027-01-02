import type { Results } from './contracts.ts'
import type { Preferences } from './schema.ts'

// What Yatma should put outside itself: the reminders to schedule, and the item under way for the
// Lock Screen. It only works out what; `notify.ts` and the live activity do the showing.

export type Notice =
  | { id: 'time-up'; title: string; body: string; at: number }
  // Every day, at a number of minutes after midnight.
  | { id: 'review'; title: string; body: string; daily: number }

export type Running = { title: string; startedAt: number; endsAt: number; next: string }

type Day = Results['viewDay']

// The item whose clock is going, and when its time is up.
export function underWay({ stack }: Day, now: number): Running | null {
  const item = stack.find((one) => one.running)
  if (!item || item.left === 0) return null
  const next = stack.find((one) => one !== item)
  return {
    title: item.entry.title,
    startedAt: now - item.worked,
    endsAt: now + item.left,
    next: next?.entry.title ?? '',
  }
}

export function noticesFor(day: Day, preferences: Preferences, now: number): Notice[] {
  const notices: Notice[] = []
  const running = underWay(day, now)
  if (preferences.timeUpNotice && running) {
    notices.push({ id: 'time-up', title: 'Time’s up: ' + running.title, body: 'Finish it, or give it more.', at: running.endsAt })
  }
  if (preferences.reviewAt !== null) {
    notices.push({ id: 'review', title: 'Review the day', body: 'Fit what’s left to the time you have.', daily: preferences.reviewAt })
  }
  return notices
}
