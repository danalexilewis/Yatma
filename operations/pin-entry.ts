import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { stackOf } from '../domains/today.domain.ts'
import { settleDay } from '../settle.ts'
export const pinEntry = {
  id: 'pinEntry',
  title: 'Pin to a time',
  purpose: 'Hold an item to a time, such as a call at 2 pm, or let it follow the stack again.',
  ...operation(
    [
      'readDays',
      'readEntries',
      'readTasks',
      'readIntervals',
      'readPreferences',
      'createEntry',
      'updateEntry',
      'deleteEntry',
    ],
    (db, { entryId, pinnedAt, now, today }: Requests['pinEntry']) => {
      const entry = stackOf(db.readEntries(), today).find((item) => item.id === entryId)
      if (!entry) throw Error('That item is no longer in the stack.')
      // A break that is pinned or let go is yours, so Yatma leaves it alone.
      db.updateEntry(entryId, { pinnedAt, afterId: null })
      settleDay(db, today, now)
      return db.readEntries().find((item) => item.id === entryId)!
    },
  ),
}
