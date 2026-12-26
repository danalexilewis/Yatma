import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { bottom, isOpen } from '../domains/tasks.domain.ts'
import { settleDay } from '../settle.ts'
export const reopenTask = {
  id: 'reopenTask',
  title: 'Reopen task',
  purpose: 'Open a finished or cancelled task again. How long it took is cleared.',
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
    (db, { taskId, now, today }: Requests['reopenTask']) => {
      const task = db.readTasks().find((item) => item.id === taskId)
      if (!task) throw Error('That task is no longer here.')
      if (isOpen(task)) throw Error('This task is already open.')
      const changed = db.updateTask(taskId, {
        status: 'todo',
        completed: null,
        actual: null,
        cancelReason: '',
        position: bottom(db.readTasks()),
      })
      settleDay(db, today, now)
      return changed
    },
  ),
}
