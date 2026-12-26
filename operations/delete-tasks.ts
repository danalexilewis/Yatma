import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { timedTask } from '../domains/focus.domain.ts'
import { liveTask } from '../domains/tasks.domain.ts'
import { settleDay } from '../settle.ts'
export const deleteTasks = {
  id: 'deleteTasks',
  title: 'Delete',
  purpose: 'Put tasks out of sight. They leave the stack, and you can bring them back.',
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
    (db, { taskIds, now, today }: Requests['deleteTasks']) => {
      const timed = timedTask(db.readEntries(), db.readIntervals())
      const deleted = taskIds.map((taskId) => {
        const task = liveTask(db.readTasks(), taskId)
        if (timed === taskId) throw Error('Pause “' + task.title + '” in Today before you delete it.')
        return db.updateTask(taskId, { deleted: now, updated: now })
      })
      settleDay(db, today, now)
      return deleted
    },
  ),
}
