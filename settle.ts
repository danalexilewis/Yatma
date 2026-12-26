import type { ModelFunctions } from './data-access.ts'
import { forgottenEnd, runningInterval } from './domains/focus.domain.ts'
import { settle } from './domains/today.domain.ts'

// Two steps that end many operations. Each is given only the data functions it names here,
// and the operation that calls it must have asked for them too.

type SettleFunctions = Pick<
  ModelFunctions,
  | 'readDays'
  | 'readEntries'
  | 'readTasks'
  | 'readIntervals'
  | 'readPreferences'
  | 'createEntry'
  | 'updateEntry'
  | 'deleteEntry'
>

// Puts a day's stack in order. The rules are `settle` in domains/today.domain.ts. A day that
// hasn't been opened is left alone.
export function settleDay(db: SettleFunctions, dayId: string, now: number) {
  const day = db.readDays().find((item) => item.id === dayId)
  if (!day?.opened) return
  const [preferences] = db.readPreferences()
  let again = true
  while (again) {
    const { create, update, remove } = settle({
      day,
      entries: db.readEntries().filter((entry) => entry.dayId === dayId),
      tasks: db.readTasks(),
      intervals: db.readIntervals(),
      preferences,
      now,
    })
    for (const id of remove) db.deleteEntry(id)
    for (const { id, changes } of update) db.updateEntry(id, changes)
    for (const entry of create) db.createEntry(entry)
    // A new item has no id until it is stored, so its break is placed on the next pass.
    again = create.length > 0
  }
}

// Stops whatever is being timed, and returns the id of its item.
export function stopClock(db: Pick<ModelFunctions, 'readIntervals' | 'updateInterval' | 'readEntries'>, now: number, today: string) {
  const running = runningInterval(db.readIntervals())
  if (!running) return
  const entry = db.readEntries().find((item) => item.id === running.entryId)
  let ended = now
  if (entry && entry.dayId !== today) ended = forgottenEnd(entry, db.readIntervals().filter((item) => item.entryId === entry.id), now)
  db.updateInterval(running.id, { ended })
  return running.entryId
}
