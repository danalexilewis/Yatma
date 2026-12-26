import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { touches } from '../domains/history.domain.ts'
export const listChanges = {
  id: 'listChanges',
  title: 'List changes',
  purpose: 'Show what was done lately, newest first, for everything or for one task.',
  ...operation(
    ['readChanges', 'readTasks', 'readEntries'],
    (db, { taskId }: Requests['listChanges']) => {
      const task = db.readTasks().find((item) => item.id === taskId)
      return db
        .readChanges()
        .filter((change) => taskId === undefined || (task && touches(change, task, db.readEntries())))
        .toReversed()
        .map(({ id, label, about, at, undone }) => ({ id, label, about, at, undone }))
    },
  ),
}
