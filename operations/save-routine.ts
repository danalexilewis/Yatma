import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { titleTaken } from '../domains/routines.domain.ts'
export const saveRoutine = {
  id: 'saveRoutine',
  title: 'Save routine',
  purpose: 'Make a routine, or change one.',
  ...operation(
    ['readRoutines', 'createRoutine', 'updateRoutine'],
    (db, { routineId, title, items }: Requests['saveRoutine']) => {
      if (titleTaken(db.readRoutines(), title, routineId)) {
        throw Error('There is already a routine called ' + title + '.')
      }
      if (routineId) return db.updateRoutine(routineId, { title, items })
      return db.createRoutine({ title, items })
    },
  ),
}
