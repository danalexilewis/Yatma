import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { lengthOf } from '../domains/focus.domain.ts'
export const listTime = {
  id: 'listTime',
  title: 'List time spent',
  purpose: 'Show each stretch of time spent on a task, or on one item in a stack.',
  ...operation(
    ['readEntries', 'readIntervals'],
    (db, { taskId, entryId, now }: Requests['listTime']) => {
      const entries = db.readEntries().filter((entry) => {
        if (entryId) return entry.id === entryId
        return entry.taskId === taskId
      })
      return db
        .readIntervals()
        .filter((interval) => entries.some((entry) => entry.id === interval.entryId))
        .sort((a, b) => a.started - b.started)
        .map((interval) => ({ interval, lasted: lengthOf(interval, now) }))
    },
  ),
}
