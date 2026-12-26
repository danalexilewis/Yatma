import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { routineEntries } from '../domains/routines.domain.ts'
import { settleDay } from '../settle.ts'
import { stackOf } from '../domains/today.domain.ts'
export const loadRoutine = {
  id: 'loadRoutine',
  title: 'Add routine to today',
  purpose: 'Add everything in a routine to today\'s stack.',
  ...operation(
    [
      'readRoutines',
      'readDays',
      'readEntries',
      'readTasks',
      'readIntervals',
      'readPreferences',
      'createEntry',
      'updateEntry',
      'deleteEntry',
    ],
    (db, { routineId, now, today }: Requests['loadRoutine']) => {
      if (!db.readDays().some((day) => day.id === today && day.opened)) throw Error('Open today first.')
      const routine = db.readRoutines().find((item) => item.id === routineId)
      if (!routine) throw Error('That routine is no longer here.')
      const added = routineEntries(routine.items, today, stackOf(db.readEntries(), today)).map((entry) => db.createEntry(entry))
      settleDay(db, today, now)
      return db.readEntries().filter((entry) => added.some((item) => item.id === entry.id))
    },
  ),
}
