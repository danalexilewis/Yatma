import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { addDays } from '../calendar.ts'
import { minutesToCarry, runningInterval } from '../domains/focus.domain.ts'
import { newDay, stackOf, taskEntry } from '../domains/today.domain.ts'
import { settleDay } from '../settle.ts'
export const deferEntry = {
  id: 'deferEntry',
  title: 'Move to another day',
  purpose: 'Move a task to a later day. Tomorrow keeps the time it has left.',
  ...operation(
    [
      'updateTask',
      'createDay',
      'readDays',
      'readEntries',
      'readTasks',
      'readIntervals',
      'readPreferences',
      'createEntry',
      'updateEntry',
      'deleteEntry',
    ],
    (db, { entryId, day, now, today }: Requests['deferEntry']) => {
      const entry = stackOf(db.readEntries(), today).find((item) => item.id === entryId)
      if (!entry) throw Error('That item is no longer in the stack.')
      const intervals = db.readIntervals()
      if (runningInterval(intervals)?.entryId === entryId) throw Error('Pause this task before moving it.')
      if (!entry.taskId) throw Error('Only a task can move to another day.')
      if (day <= today) throw Error('Choose a later day.')
      const task = db.updateTask(entry.taskId, { scheduledDate: day, followUpOn: null, updated: now })
      db.updateEntry(entryId, { status: 'deferred' })

      if (day === addDays(today, 1)) {
        if (!db.readDays().some((item) => item.id === day)) db.createDay(newDay(day))
        const waiting = stackOf(db.readEntries(), day)
        db.createEntry({
          ...taskEntry(day, task, entry.minutes),
          minutes: minutesToCarry(entry, intervals, now),
          position: waiting.length,
          carried: true,
        })
      }
      settleDay(db, today, now)
      return task
    },
  ),
}
