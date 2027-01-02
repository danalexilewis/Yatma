import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { addDays } from '../calendar.ts'
import { carriedEntry, newDay, stackOf } from '../domains/today.domain.ts'
import { settleDay, stopClock } from '../settle.ts'
export const deferRest = {
  id: 'deferRest',
  title: 'Move the rest to tomorrow',
  purpose: 'Close the day: every task left goes to tomorrow, and activities and breaks left are taken off.',
  ...operation(
    [
      'updateTask',
      'createDay',
      'updateInterval',
      'readDays',
      'readEntries',
      'readTasks',
      'readIntervals',
      'readPreferences',
      'createEntry',
      'updateEntry',
      'deleteEntry',
    ],
    (db, { now, today }: Requests['deferRest']) => {
      const left = stackOf(db.readEntries(), today)
      if (!left.some((entry) => entry.taskId)) throw Error('No task is left to move.')
      stopClock(db, now, today)
      const day = addDays(today, 1)
      if (!db.readDays().some((item) => item.id === day)) db.createDay(newDay(day))
      const intervals = db.readIntervals()
      let position = stackOf(db.readEntries(), day).length
      const moved = []
      for (const entry of left) {
        if (!entry.taskId) {
          db.updateEntry(entry.id, { status: 'skipped' })
          continue
        }
        const task = db.updateTask(entry.taskId, { scheduledDate: day, followUpOn: null, updated: now })
        db.updateEntry(entry.id, { status: 'deferred' })
        db.createEntry(carriedEntry(day, task, entry, intervals, now, position))
        position += 1
        moved.push(task)
      }
      settleDay(db, today, now)
      return moved
    },
  ),
}
