import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { isOpen } from '../domains/tasks.domain.ts'
import { runningInterval } from '../domains/focus.domain.ts'
import { settleDay, stopClock } from '../settle.ts'
export const completeTask = {
  id: 'completeTask',
  title: 'Complete task',
  purpose: 'Finish a task, and stop its clock if it is running.',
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
      'updateInterval',
    ],
    (db, { taskId, actual, now, today }: Requests['completeTask']) => {
      const task = db.readTasks().find((item) => item.id === taskId)
      if (!task) throw Error('That task is no longer here.')
      if (!isOpen(task)) throw Error('This task is already closed.')
      const mine = db.readEntries().filter((entry) => entry.taskId === taskId)
      const running = runningInterval(db.readIntervals())
      if (mine.some((entry) => entry.id === running?.entryId)) stopClock(db, now, today)
      for (const entry of mine) if (entry.status === 'pending') db.updateEntry(entry.id, { status: 'done' })
      const done = db.updateTask(taskId, {
        status: 'done',
        completed: now,
        actual: actual ?? null,
        followUpOn: null,
        replied: false,
      })
      settleDay(db, today, now)
      return done
    },
  ),
}
