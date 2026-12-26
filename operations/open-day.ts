import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { newDay, stackOf } from '../domains/today.domain.ts'
import { routineEntries } from '../domains/routines.domain.ts'
import { settleDay, stopClock } from '../settle.ts'
export const openDay = {
  id: 'openDay',
  title: 'Open day',
  purpose: 'Start today\'s stack: what prepares you, what came from yesterday, then the rest.',
  ...operation(
    [
      'createDay',
      'updateDay',
      'readRoutines',
      'readDays',
      'readEntries',
      'readTasks',
      'readIntervals',
      'readPreferences',
      'createEntry',
      'updateEntry',
      'deleteEntry',
      'updateInterval',
    ],
    (db, { now, today }: Requests['openDay']) => {
      const before = db.readDays().find((item) => item.id === today)
      if (before?.opened) return before
      stopClock(db, now, today)

      const [preferences] = db.readPreferences()
      const day = before ?? db.createDay(newDay(today))
      const routine = db.readRoutines().find((item) => item.id === preferences.openingRoutineId)
      const carried = stackOf(db.readEntries(), today)
      for (const entry of routineEntries(routine?.items ?? [], today, carried)) db.createEntry(entry)
      const opened = db.updateDay(day.id, { opened: true })
      settleDay(db, today, now)
      return opened
    },
  ),
}
