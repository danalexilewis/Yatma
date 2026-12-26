import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { runningInterval } from '../domains/focus.domain.ts'
import { planUndo } from '../domains/history.domain.ts'
import { settleDay, stopClock } from '../settle.ts'
export const undoChanges = {
  id: 'undoChanges',
  title: 'Undo',
  purpose: 'Undo one change, or several together. Whatever was changed later stays, and so does time spent.',
  ...operation(
    [
      'readChanges',
      'updateChange',
      'restoreRows',
      'readProjects',
      'readRoutines',
      'updateInterval',
      'deleteInterval',
      'readDays',
      'readEntries',
      'readTasks',
      'readIntervals',
      'readPreferences',
      'createEntry',
      'updateEntry',
      'deleteEntry',
    ],
    (db, { changeIds, reason = '', now, today }: Requests['undoChanges']) => {
      let changes = db.readChanges()
      const chosen = changes.filter((change) => changeIds.includes(change.id) && change.undone === null)
      if (chosen.length < new Set(changeIds).size) throw Error('That change can no longer be undone.')

      const undone: string[] = []
      const kept = new Set<string>()
      // The newest goes first, so that each finds things as it left them.
      for (const change of chosen.toReversed()) {
        const plan = planUndo(change, changes, {
          projects: db.readProjects(),
          tasks: db.readTasks(),
          days: db.readDays(),
          entries: db.readEntries(),
          intervals: db.readIntervals(),
          routines: db.readRoutines(),
          preferences: db.readPreferences(),
          changes,
        })
        for (const name of plan.kept) kept.add(name)
        if (plan.restore.length === 0 && plan.kept.length > 0) continue

        const running = runningInterval(db.readIntervals())
        const isLeaving = plan.restore.some((item) => item.id === running?.entryId && item.fields === null)
        if (running && (running.started === change.at || isLeaving)) stopClock(db, now, today)
        db.restoreRows(plan.restore)
        // An item the change added has gone, and the time spent on it goes too.
        const entries = db.readEntries()
        for (const interval of db.readIntervals()) {
          if (!entries.some((entry) => entry.id === interval.entryId)) db.deleteInterval(interval.id)
        }
        undone.push(change.id)
        changes = changes.map((item) => {
          if (item.id !== change.id) return item
          return { ...item, undone: { at: now, reason } }
        })
      }
      if (undone.length === 0) {
        throw Error('Nothing was undone, so that later work isn’t lost. Changed since: ' + [...kept].join(', ') + '.')
      }
      settleDay(db, today, now)
      for (const id of undone) db.updateChange(id, { undone: { at: now, reason } })
      return { undone, kept: [...kept] }
    },
  ),
}
