import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { plainEntry, stackOf } from '../domains/today.domain.ts'
import { settleDay } from '../settle.ts'
export const addEntry = {
  id: 'addEntry',
  title: 'Add activity or break',
  purpose: 'Add something to today that isn\'t a task, at the end of the stack.',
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
    (db, { kind, title, minutes, pinnedAt = null, now, today }: Requests['addEntry']) => {
      if (!db.readDays().some((day) => day.id === today && day.opened)) throw Error('Open today first.')
      const places = stackOf(db.readEntries(), today).map((item) => item.position)
      const entry = db.createEntry({
        ...plainEntry(today, kind, title, minutes),
        position: Math.max(-1, ...places) + 1,
        pinnedAt,
      })
      settleDay(db, today, now)
      return db.readEntries().find((item) => item.id === entry.id)!
    },
  ),
}
