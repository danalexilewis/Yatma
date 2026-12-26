import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { runningInterval } from '../domains/focus.domain.ts'
import { latest } from '../domains/history.domain.ts'
import { stopClock } from '../settle.ts'
export const undoChange = {
  id: 'undoChange',
  title: 'Undo',
  purpose: 'Put everything back as it was before the last change. Time already spent is kept.',
  ...operation(
    [
      'readChanges',
      'restoreRows',
      'deleteChange',
      'readEntries',
      'readIntervals',
      'updateInterval',
      'deleteInterval',
    ],
    (db, { changeId, now, today }: Requests['undoChange']) => {
      const change = latest(db.readChanges())
      if (!change || change.id !== changeId) throw Error('Something newer has changed since. Undo that first.')
      const running = runningInterval(db.readIntervals())
      if (change.rows.some((row) => row.id === running?.entryId)) stopClock(db, now, today)
      db.restoreRows(change.rows)
      // An item the change added has gone, and the time spent on it goes too.
      const entries = db.readEntries()
      for (const interval of db.readIntervals()) {
        if (!entries.some((entry) => entry.id === interval.entryId)) db.deleteInterval(interval.id)
      }
      db.deleteChange(change.id)
      return { id: change.id, label: change.label, at: change.at }
    },
  ),
}
