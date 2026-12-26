import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { isOpen } from '../domains/tasks.domain.ts'
import { runningInterval } from '../domains/focus.domain.ts'
import { settleDay } from '../settle.ts'
export const scheduleTask = {
  id: 'scheduleTask',
  title: 'Schedule task',
  purpose: 'Choose the day to do a task, or take it off its day.',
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
    (db, { taskId, day, now, today }: Requests['scheduleTask']) => {
      const task = db.readTasks().find((item) => item.id === taskId)
      if (!task) throw Error('That task is no longer here.')
      if (!isOpen(task)) throw Error('Reopen this task before you give it a day.')
      if (day !== null && day < today) throw Error('Choose today or a later day.')
      if (day !== today) {
        const running = runningInterval(db.readIntervals())
        const timed = db.readEntries().find((entry) => entry.id === running?.entryId)
        if (timed?.taskId === taskId) throw Error('Pause this task in Today before moving it.')
      }
      // A task with a day of its own is no longer waiting on somebody.
      const changed = db.updateTask(taskId, { scheduledDate: day, followUpOn: null })
      settleDay(db, today, now)
      return changed
    },
  ),
}
