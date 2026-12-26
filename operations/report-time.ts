import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { liveTask } from '../domains/tasks.domain.ts'
export const reportTime = {
  id: 'reportTime',
  title: 'Change how long it took',
  purpose: 'Say how long a finished task took, at any time.',
  ...operation(
    ['readTasks', 'updateTask'],
    (db, { taskId, minutes, now }: Requests['reportTime']) => {
      const task = liveTask(db.readTasks(), taskId)
      if (task.status !== 'done') throw Error('Finish this task before you say how long it took.')
      return db.updateTask(taskId, { actual: minutes, updated: now })
    },
  ),
}
