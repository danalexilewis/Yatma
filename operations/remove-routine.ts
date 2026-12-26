import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
export const removeRoutine = {
  id: 'removeRoutine',
  title: 'Remove routine',
  purpose: 'Delete a routine. Days that already used it keep their items.',
  ...operation(
    ['deleteRoutine', 'readPreferences', 'updatePreferences'],
    (db, { routineId }: Requests['removeRoutine']) => {
      const [preferences] = db.readPreferences()
      if (preferences.openingRoutineId === routineId) {
        db.updatePreferences(preferences.id, { openingRoutineId: null })
      }
      return db.deleteRoutine(routineId)
    },
  ),
}
