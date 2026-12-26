import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { runningInterval } from '../domains/focus.domain.ts'
import { settleDay, stopClock } from '../settle.ts'
import { stackOf } from '../domains/today.domain.ts'
import { top } from '../domains/tasks.domain.ts'
export const playEntry = {
  id: 'playEntry',
  title: 'Start item',
  purpose: 'Start the clock on an item and bring it to the top. What you were doing waits just below.',
  ...operation(
    [
      'createInterval',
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
    (db, { entryId, now, today }: Requests['playEntry']) => {
      const entry = stackOf(db.readEntries(), today).find((item) => item.id === entryId)
      if (!entry) throw Error('That item is no longer in the stack.')
      const before = runningInterval(db.readIntervals())?.entryId
      if (before === entryId) return entry
      stopClock(db, now, today)
      const first = stackOf(db.readEntries(), today)[0].position
      if (before && db.readEntries().some((item) => item.id === before && item.dayId === today)) {
        db.updateEntry(before, { position: first - 1 })
      }
      db.updateEntry(entryId, { position: first - 2 })
      db.createInterval({ entryId, started: now, ended: null, corrected: null })
      if (entry.taskId) {
        const tasks = db.readTasks()
        const task = tasks.find((item) => item.id === entry.taskId)!
        if (task.status === 'todo') db.updateTask(task.id, { status: 'in_progress', position: top(tasks), updated: now })
      }
      settleDay(db, today, now)
      return db.readEntries().find((item) => item.id === entryId)!
    },
  ),
}
