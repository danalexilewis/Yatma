import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { plainEntry, stackOf } from '../domains/today.domain.ts'
import { settleDay, stopClock } from '../settle.ts'
export const takeBreak = {
  id: 'takeBreak',
  title: 'Take a break',
  purpose: 'Start a break now. What you were doing waits just below it.',
  ...operation(
    [
      'createInterval',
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
    (db, { minutes, now, today }: Requests['takeBreak']) => {
      if (!db.readDays().some((day) => day.id === today && day.opened)) throw Error('Open today first.')
      stopClock(db, now, today)
      const [preferences] = db.readPreferences()
      const first = stackOf(db.readEntries(), today).at(0)?.position ?? 0
      const entry = db.createEntry({
        ...plainEntry(today, 'break', 'Break', minutes ?? preferences.breakMinutes),
        position: first - 1,
      })
      db.createInterval({ entryId: entry.id, started: now, ended: null, corrected: null })
      settleDay(db, today, now)
      return db.readEntries().find((item) => item.id === entry.id)!
    },
  ),
}
