import type { Entry, Interval, Scene } from '../schema.ts'
export const focusDomain = {
  id: 'focus',
  name: 'Focus',
  color: '#1E7F5C',
  x: 850,
  y: 90,
  brief: 'Working on one thing at a time, against its own clock.',
  owns: ['playEntry', 'pauseEntry', 'finishEntry', 'takeBreak', 'listTime', 'correctTime', 'reportTime', 'setSound', 'setNotices'],
} as const

const MINUTE = 60 * 1000

export function runningInterval(intervals: Interval[]) {
  return intervals.find((interval) => interval.ended === null)
}

// Milliseconds one stretch lasted, or what somebody says it lasted.
export function lengthOf(interval: Interval, now: number) {
  if (interval.corrected !== null) return interval.corrected
  return Math.max(0, (interval.ended ?? now) - interval.started)
}

// Milliseconds spent on one item so far.
export function workedOn(entryId: string, intervals: Interval[], now: number) {
  let total = 0
  for (const interval of intervals) {
    if (interval.entryId !== entryId) continue
    total += lengthOf(interval, now)
  }
  return total
}

// Milliseconds left of what an item was given. It never goes below zero.
export function leftOn(entry: Entry, intervals: Interval[], now: number) {
  return Math.max(0, entry.minutes * MINUTE - workedOn(entry.id, intervals, now))
}

// Whole minutes left, for giving an item to another day. There is always at least one.
export function minutesToCarry(entry: Entry, intervals: Interval[], now: number) {
  return Math.max(1, Math.ceil(leftOn(entry, intervals, now) / MINUTE))
}

// A clock left running overnight stops when the item's time was up, not in the morning.
export function forgottenEnd(entry: Entry, intervals: Interval[], now: number) {
  const open = runningInterval(intervals)
  if (!open) return now
  const earlier = intervals.filter((interval) => interval !== open)
  return Math.min(now, open.started + leftOn(entry, earlier, open.started))
}

// Choosing a view turns its sound on, so that you hear what you chose. The quiet one has none.
export function mutedFor(scene: Scene) {
  return scene === 'quiet'
}

// The id of the task being timed, if a task is.
export function timedTask(entries: Entry[], intervals: Interval[]) {
  const running = runningInterval(intervals)
  return entries.find((entry) => entry.id === running?.entryId)?.taskId ?? null
}
