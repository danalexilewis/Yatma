import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { runningInterval } from '../domains/focus.domain.ts'
import { settleDay } from '../settle.ts'
import { stackOf } from '../domains/today.domain.ts'
export const removeEntry = {
  id: 'removeEntry',
  title: 'Take off today',
  purpose: 'Take an item out of the stack. A task goes back to your list, and the review offers it again.',
  ...operation(
    [
      'updateDay',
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
    (db, { entryId, now, today }: Requests['removeEntry']) => {
      const entry = stackOf(db.readEntries(), today).find((item) => item.id === entryId)
      if (!entry) throw Error('That item is no longer in the stack.')
      if (runningInterval(db.readIntervals())?.entryId === entryId) throw Error('Pause this item before removing it.')
      const day = db.readDays().find((item) => item.id === today)!
      // An automatic break stays away from this spot for the rest of the day.
      if (entry.afterId) db.updateDay(today, { noBreakAfter: [...day.noBreakAfter, entry.afterId] })
      if (entry.taskId) {
        db.updateTask(entry.taskId, { scheduledDate: null, updated: now })
        const others = day.returned.filter((id) => id !== entry.taskId)
        db.updateDay(today, { returned: [...others, entry.taskId] })
      }
      let status: 'removed' | 'skipped' = 'removed'
      if (entry.kind === 'break') status = 'skipped'
      const gone = db.updateEntry(entryId, { status })
      settleDay(db, today, now)
      return gone
    },
  ),
}
