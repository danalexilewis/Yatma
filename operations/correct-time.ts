import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { settleDay } from '../settle.ts'
export const correctTime = {
  id: 'correctTime',
  title: 'Correct time spent',
  purpose: 'Say how long a stretch really was, or go back to what the clock counted.',
  ...operation(
    [
      'correctInterval',
      'readDays',
      'readEntries',
      'readTasks',
      'readIntervals',
      'readPreferences',
      'createEntry',
      'updateEntry',
      'deleteEntry',
    ],
    (db, { intervalId, minutes, now, today }: Requests['correctTime']) => {
      const interval = db.readIntervals().find((item) => item.id === intervalId)
      if (!interval) throw Error('That time is no longer here.')
      if (interval.ended === null) throw Error('Pause before you correct the time.')
      let corrected = null
      if (minutes !== null) corrected = minutes * 60000
      const changed = db.correctInterval(intervalId, corrected)
      settleDay(db, today, now)
      return changed
    },
  ),
}
