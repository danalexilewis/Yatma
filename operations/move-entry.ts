import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { settleDay } from '../settle.ts'
import { stackOf } from '../domains/today.domain.ts'
export const moveEntry = {
  id: 'moveEntry',
  title: 'Move item',
  purpose: 'Move an item up or down the stack.',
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
    (db, { entryId, to, now, today }: Requests['moveEntry']) => {
      const entry = stackOf(db.readEntries(), today).find((item) => item.id === entryId)
      if (!entry) throw Error('That item is no longer in the stack.')
      const steps = { up: -1.5, down: 1.5, top: -Infinity, bottom: Infinity }
      const last = stackOf(db.readEntries(), today).length
      const position = Math.max(-1, Math.min(last, entry.position + steps[to]))
      // Moving an automatic break makes it yours, so Yatma leaves it where you put it.
      db.updateEntry(entryId, { position, afterId: null })
      settleDay(db, today, now)
      return db.readEntries().find((item) => item.id === entryId)!
    },
  ),
}
