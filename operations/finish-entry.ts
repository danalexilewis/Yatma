import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { runningInterval } from '../domains/focus.domain.ts'
import { settleDay, stopClock } from '../settle.ts'
import { stackOf } from '../domains/today.domain.ts'
export const finishEntry = {
  id: 'finishEntry',
  title: 'Finish item',
  purpose: 'Finish an item, and the task behind it. Say how long it took if you like.',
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
    (db, { entryId, actual, now, today }: Requests['finishEntry']) => {
      const entry = stackOf(db.readEntries(), today).find((item) => item.id === entryId)
      if (!entry) throw Error('That item is no longer in the stack.')
      if (runningInterval(db.readIntervals())?.entryId === entryId) stopClock(db, now, today)
      const done = db.updateEntry(entryId, { status: 'done' })
      if (entry.taskId) {
        db.updateTask(entry.taskId, {
          status: 'done',
          completed: now,
          actual: actual ?? null,
          followUpOn: null,
          replied: false,
          updated: now,
        })
      }
      settleDay(db, today, now)
      return done
    },
  ),
}
