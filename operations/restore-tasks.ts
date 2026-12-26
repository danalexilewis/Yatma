import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { settleDay } from '../settle.ts'
export const restoreTasks = {
  id: 'restoreTasks',
  title: 'Bring back',
  purpose: 'Bring back deleted tasks as they were, on the day they had.',
  ...operation(
    [
      'updateTask',
      'readDays',
      'readEntries',
      'readTasks',
      'readIntervals',
      'readPreferences',
      'createEntry',
      'updateEntry',
      'deleteEntry',
    ],
    (db, { taskIds, now, today }: Requests['restoreTasks']) => {
      const restored = taskIds.map((taskId) => {
        const task = db.readTasks().find((item) => item.id === taskId)
        if (!task) throw Error('That task is no longer here.')
        if (task.deleted === null) throw Error('“' + task.title + '” hasn’t been deleted.')
        return db.updateTask(taskId, { deleted: null, updated: now })
      })
      settleDay(db, today, now)
      return restored
    },
  ),
}
