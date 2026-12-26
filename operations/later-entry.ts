import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { runningInterval, workedOn } from '../domains/focus.domain.ts'
import { settleDay, stopClock } from '../settle.ts'
import { stackOf } from '../domains/today.domain.ts'
export const laterEntry = {
  id: 'laterEntry',
  title: 'Do later today',
  purpose: 'Stop this item and move it to the bottom. One that has run out needs more minutes.',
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
    (db, { entryId, minutes, now, today }: Requests['laterEntry']) => {
      const entry = stackOf(db.readEntries(), today).find((item) => item.id === entryId)
      if (!entry) throw Error('That item is no longer in the stack.')
      const intervals = db.readIntervals()
      const spent = Math.ceil(workedOn(entryId, intervals, now) / 60000)
      if (!minutes && spent >= entry.minutes) throw Error('Its time has run out. Say how many more minutes it needs.')
      if (runningInterval(intervals)?.entryId === entryId) stopClock(db, now, today)
      let total = entry.minutes
      if (minutes) total = Math.min(1440, spent + minutes)
      const last = stackOf(db.readEntries(), today).length
      db.updateEntry(entryId, { position: last, minutes: total, afterId: null })
      settleDay(db, today, now)
      return db.readEntries().find((item) => item.id === entryId)!
    },
  ),
}
