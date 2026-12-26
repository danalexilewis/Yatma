import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { isOpen, liveTask } from '../domains/tasks.domain.ts'
import { runningInterval } from '../domains/focus.domain.ts'
import { settleDay } from '../settle.ts'
export const cancelTask = {
  id: 'cancelTask',
  title: 'Cancel task',
  purpose: 'Decide not to do a task. It is kept, with your reason.',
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
    (db, { taskId, reason, now, today }: Requests['cancelTask']) => {
      const task = liveTask(db.readTasks(), taskId)
      if (!isOpen(task)) throw Error('This task is already closed.')
      const running = runningInterval(db.readIntervals())
      const timed = db.readEntries().find((entry) => entry.id === running?.entryId)
      if (timed?.taskId === taskId) throw Error('Pause this task in Today before moving it.')
      const changed = db.updateTask(taskId, {
        status: 'cancelled',
        cancelReason: reason ?? '',
        scheduledDate: null,
        followUpOn: null,
        replied: false,
        updated: now,
      })
      settleDay(db, today, now)
      return changed
    },
  ),
}
