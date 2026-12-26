import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { settleDay } from '../settle.ts'
import { placeBefore, stackOf } from '../domains/today.domain.ts'
export const placeEntry = {
  id: 'placeEntry',
  title: 'Place item',
  purpose: 'Put an item just before another in the stack, or at the end.',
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
    (db, { entryId, before, now, today }: Requests['placeEntry']) => {
      const stack = stackOf(db.readEntries(), today)
      const entry = stack.find((item) => item.id === entryId)
      if (!entry) throw Error('That item is no longer in the stack.')
      if (before === entryId) return entry
      // Moving an automatic break makes it yours, so Yatma leaves it where you put it.
      db.updateEntry(entryId, { position: placeBefore(stack, before), afterId: null })
      settleDay(db, today, now)
      return db.readEntries().find((item) => item.id === entryId)!
    },
  ),
}
