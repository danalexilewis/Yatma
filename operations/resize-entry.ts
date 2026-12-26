import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { settleDay } from '../settle.ts'
import { stackOf } from '../domains/today.domain.ts'
export const resizeEntry = {
  id: 'resizeEntry',
  title: 'Change minutes',
  purpose: 'Give an item more or less time, up to a day.',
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
    (db, { entryId, minutes, now, today }: Requests['resizeEntry']) => {
      const entry = stackOf(db.readEntries(), today).find((item) => item.id === entryId)
      if (!entry) throw Error('That item is no longer in the stack.')
      db.updateEntry(entryId, { minutes, afterId: null })
      settleDay(db, today, now)
      return db.readEntries().find((item) => item.id === entryId)!
    },
  ),
}
