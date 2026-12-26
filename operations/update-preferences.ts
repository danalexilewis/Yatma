import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { settleDay } from '../settle.ts'
export const updatePreferences = {
  id: 'updatePreferences',
  title: 'Change preferences',
  purpose: 'Change breaks, the usual length of a task, the opening routine or the Focus scene.',
  ...operation(
    [
      'updatePreferences',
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
    (db, { now, today, ...changes }: Requests['updatePreferences']) => {
      const routineId = changes.openingRoutineId
      if (routineId && !db.readRoutines().some((routine) => routine.id === routineId)) {
        throw Error('That routine is no longer here.')
      }
      const [before] = db.readPreferences()
      const preferences = db.updatePreferences(before.id, changes)
      settleDay(db, today, now)
      return preferences
    },
  ),
}
