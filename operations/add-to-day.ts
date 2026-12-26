import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { isOpen } from '../domains/tasks.domain.ts'
import { runningInterval } from '../domains/focus.domain.ts'
import { settleDay } from '../settle.ts'
import { stackOf } from '../domains/today.domain.ts'
export const addToDay = {
  id: 'addToDay',
  title: 'Add to today',
  purpose: 'Put a task in today\'s stack: at the top, after what you are doing, or at the end.',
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
    (db, { taskId, place, now, today }: Requests['addToDay']) => {
      if (!db.readDays().some((day) => day.id === today && day.opened)) throw Error('Open today first.')
      const task = db.readTasks().find((item) => item.id === taskId)
      if (!task) throw Error('That task is no longer here.')
      if (!isOpen(task)) throw Error('Reopen this task before you add it to today.')
      db.updateTask(taskId, { scheduledDate: today, followUpOn: null })
      settleDay(db, today, now)

      const stack = stackOf(db.readEntries(), today)
      const entry = stack.find((item) => item.taskId === taskId)!
      if (place === 'end') return entry
      // Half a step puts it between two items. Settling numbers them again.
      const running = stack.findIndex((item) => item.id === runningInterval(db.readIntervals())?.entryId)
      let position = stack[0].position - 1
      if (place === 'next') position = Math.max(0, running) + 0.5
      if (entry.position === 0 && place === 'next') position = 0
      db.updateEntry(entry.id, { position })
      settleDay(db, today, now)
      return db.readEntries().find((item) => item.id === entry.id)!
    },
  ),
}
