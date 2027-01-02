import type { Day, Entry, Interval, Preferences, Task } from '../schema.ts'
import { leftOn, minutesToCarry, runningInterval, workedOn } from './focus.domain.ts'
import { isOpen } from './tasks.domain.ts'
export const todayDomain = {
  id: 'today',
  name: 'Today',
  color: '#80450D',
  x: 470,
  y: 90,
  brief: 'One stack to work down, with breaks put in as the work adds up.',
  owns: [
    'openDay',
    'viewDay',
    'addToDay',
    'addEntry',
    'moveEntry',
    'placeEntry',
    'resizeEntry',
    'laterEntry',
    'deferEntry',
    'removeEntry',
    'pinEntry',
    'deferRest',
  ],
} as const

export type NewEntry = Omit<Entry, 'id'>
const MINUTE = 60 * 1000

export const USUAL_BUDGET = 480

export function newDay(id: string): Day {
  return { id, opened: false, budget: USUAL_BUDGET, noBreakAfter: [], reviewed: false, returned: [], suggested: [] }
}

export function stackOf(entries: Entry[], dayId: string) {
  return entries
    .filter((entry) => entry.dayId === dayId && entry.status === 'pending')
    .sort((a, b) => a.position - b.position)
}

// Where to put an item so that it comes just before another, or last without one. Half a step
// fits between two items, and settling numbers them again.
export function placeBefore(stack: Entry[], before: string | null) {
  if (before === null) return stack.length
  const next = stack.find((entry) => entry.id === before)
  if (!next) throw Error('The stack has changed. Try again.')
  return next.position - 0.5
}

// An automatic break that nobody has started yet. Yatma may move or drop these.
function untouched(entry: Entry, intervals: Interval[]) {
  return entry.afterId !== null && !intervals.some((interval) => interval.entryId === entry.id)
}

type Records = {
  day: Day
  // The entries of this day only.
  entries: Entry[]
  tasks: Task[]
  intervals: Interval[]
  preferences: Preferences
  now: number
}

// What has to change for a day's stack to be in order.
export type Settlement = { create: NewEntry[]; update: { id: string; changes: Partial<NewEntry> }[]; remove: string[] }

// Puts a day in order after a change:
// 1. Every open task scheduled for the day is in the stack once, and nothing else is.
// 2. A break follows each stretch of work as long as `workMinutes`, but never ends the day.
// 3. Items are numbered from 0, in your order. Pinned ones come after, because their time
//    places them and not their number.
export function settle({ day, entries, tasks, intervals, preferences, now }: Records): Settlement {
  const result: Settlement = { create: [], update: [], remove: [] }
  const due = tasks.filter((task) => isOpen(task) && task.scheduledDate === day.id)
  const stack: (Entry | NewEntry)[] = []

  for (const entry of stackOf(entries, day.id)) {
    if (untouched(entry, intervals)) continue
    const belongs = entry.kind !== 'task' || due.some((task) => task.id === entry.taskId)
    if (belongs) stack.push(entry)
    else result.update.push({ id: entry.id, changes: { status: 'removed' } })
  }
  for (const task of due.sort((a, b) => a.position - b.position)) {
    if (stack.some((entry) => entry.taskId === task.id)) continue
    // A task that was here before comes back with the time already spent on it.
    const before = entries.findLast((entry) => entry.taskId === task.id)
    stack.push(before ?? taskEntry(day.id, task, preferences.defaultMinutes))
  }

  const breaks = entries.filter((entry) => entry.status === 'pending' && untouched(entry, intervals))
  const flexible = stack.filter((entry) => entry.pinnedAt === null)
  const pinned = stack.filter((entry) => entry.pinnedAt !== null)
  const planned: (Entry | NewEntry)[] = [...withBreaks(flexible, { day, breaks, intervals, preferences, now }), ...pinned]
  planned.forEach((entry, position) => {
    if (!('id' in entry)) {
      result.create.push({ ...entry, position })
      return
    }
    const changes: Partial<NewEntry> = {}
    if (entry.position !== position) changes.position = position
    if (entry.status !== 'pending') changes.status = 'pending'
    if (Object.keys(changes).length > 0) result.update.push({ id: entry.id, changes })
  })
  for (const entry of breaks) if (!planned.includes(entry)) result.remove.push(entry.id)
  return result
}

type BreakRecords = Omit<Records, 'entries' | 'tasks'> & { breaks: Entry[] }

function withBreaks(stack: (Entry | NewEntry)[], { day, breaks, intervals, preferences, now }: BreakRecords) {
  if (!preferences.automaticBreaks) return stack
  const planned: (Entry | NewEntry)[] = []
  let worked = 0
  stack.forEach((entry, i) => {
    planned.push(entry)
    if (entry.kind === 'break') {
      worked = 0
      return
    }
    worked += minutesLeft(entry, intervals, now)
    const next = stack[i + 1]
    if (worked < preferences.workMinutes || !next || next.kind === 'break') return
    worked = 0
    // A new item has no id for a break to follow, so its break comes the next time round.
    if (!('id' in entry) || day.noBreakAfter.includes(entry.id)) return
    const kept = breaks.find((item) => item.afterId === entry.id)
    planned.push(kept ?? breakEntry(day.id, preferences.breakMinutes, entry.id))
  })
  return planned
}

function minutesLeft(entry: Entry | NewEntry, intervals: Interval[], now: number) {
  if ('id' in entry) return leftOn(entry, intervals, now) / MINUTE
  return entry.minutes
}

const blank = { taskId: null, position: 0, status: 'pending', afterId: null, preparation: false, carried: false, pinnedAt: null } as const

export function taskEntry(dayId: string, task: Task, usualMinutes: number): NewEntry {
  return {
    ...blank,
    dayId,
    kind: 'task',
    taskId: task.id,
    title: task.title,
    minutes: task.estimate ?? usualMinutes,
  }
}

export function breakEntry(dayId: string, minutes: number, afterId: string | null): NewEntry {
  return { ...blank, dayId, kind: 'break', title: 'Break', minutes, afterId }
}

export function plainEntry(dayId: string, kind: 'activity' | 'break', title: string, minutes: number): NewEntry {
  return { ...blank, dayId, kind, title, minutes }
}

// The item a task leaves for tomorrow, with the time it has left. A pin belongs to its day, so it
// stays behind.
export function carriedEntry(day: string, task: Task, entry: Entry, intervals: Interval[], now: number, position: number): NewEntry {
  return {
    ...taskEntry(day, task, entry.minutes),
    minutes: minutesToCarry(entry, intervals, now),
    position,
    carried: true,
  }
}

export type Placed = {
  entry: Entry
  worked: number
  left: number
  running: boolean
  starts: number
  ends: number
  // The pinned item that interrupts it, if one does.
  stops: string | null
}

// When each item starts and ends, if you work straight down the stack from now. Pinned items
// happen at their time, and whatever is under way then stops for them and carries on after. The
// answer is in the order things happen.
export function forecast(stack: Entry[], intervals: Interval[], now: number): Placed[] {
  const running = runningInterval(intervals)
  // One that is running, or whose time has passed, is due now.
  const due = (entry: Entry) => {
    if (running?.entryId === entry.id) return now
    return Math.max(now, entry.pinnedAt!)
  }
  const waiting = stack.filter((entry) => entry.pinnedAt !== null).sort((a, b) => due(a) - due(b))
  let clock = now

  function place(entry: Entry): Placed {
    const left = leftOn(entry, intervals, now)
    const starts = clock
    clock += left
    return {
      entry,
      worked: workedOn(entry.id, intervals, now),
      left,
      running: running?.entryId === entry.id,
      starts,
      ends: clock,
      stops: null,
    }
  }

  const placed: Placed[] = []
  for (const entry of stack) {
    if (entry.pinnedAt !== null) continue
    // Nothing goes ahead of the item whose clock is going: you are on it already.
    const going = running?.entryId === entry.id
    while (!going && waiting.length > 0 && due(waiting[0]) <= clock) placed.push(place(waiting.shift()!))
    const item = place(entry)
    placed.push(item)
    // Whatever is pinned inside it takes its turn, and the rest of the item follows.
    while (waiting.length > 0 && due(waiting[0]) < item.ends && !(going && due(waiting[0]) <= now)) {
      const pinned = waiting.shift()!
      clock = due(pinned)
      const other = place(pinned)
      placed.push(other)
      item.stops ??= pinned.title
      item.ends += other.left
      clock = item.ends
    }
  }
  for (const entry of waiting) {
    clock = Math.max(clock, due(entry))
    placed.push(place(entry))
  }
  return placed
}

// Minutes of open tasks against the minutes free for them. Activities and breaks don't count.
export function loadOf(stack: Entry[], day: Day) {
  let planned = 0
  for (const entry of stack) if (entry.kind === 'task') planned += entry.minutes
  return { planned, budget: day.budget, left: day.budget - planned }
}
