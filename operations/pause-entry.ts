import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { settleDay, stopClock } from '../settle.ts'
export const pauseEntry = {
  id: 'pauseEntry',
  title: 'Pause',
  purpose: 'Stop the clock. The item stays at the top with the time it has left.',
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
      'updateInterval',
    ],
    (db, { now, today }: Requests['pauseEntry']) => {
      const entryId = stopClock(db, now, today)
      const entry = db.readEntries().find((item) => item.id === entryId)
      if (!entry) throw Error('Nothing is running.')
      settleDay(db, today, now)
      return db.readEntries().find((item) => item.id === entry.id)!
    },
  ),
}
