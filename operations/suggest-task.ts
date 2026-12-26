import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { timedTask } from '../domains/focus.domain.ts'
import { orderSuggestions, suggest } from '../domains/review.domain.ts'
import { liveTask } from '../domains/tasks.domain.ts'
import { settleDay } from '../settle.ts'
export const suggestTask = {
  id: 'suggestTask',
  title: 'Place suggestion',
  purpose: 'Put a task where you want it in the suggestions. One in today leaves the stack.',
  ...operation(
    [
      'updateDay',
      'updateTask',
      'readDays',
      'readEntries',
      'readTasks',
      'readIntervals',
      'readPreferences',
      'createEntry',
      'updateEntry',
      'deleteEntry',
    ],
    (db, { taskId, before, now, today }: Requests['suggestTask']) => {
      const day = db.readDays().find((item) => item.id === today)
      if (!day?.opened) throw Error('Open today first.')
      let task = liveTask(db.readTasks(), taskId)
      if (task.scheduledDate === today) {
        if (timedTask(db.readEntries(), db.readIntervals()) === taskId) throw Error('Pause this item before removing it.')
        task = db.updateTask(taskId, { scheduledDate: null, updated: now })
        const others = day.returned.filter((id) => id !== taskId)
        db.updateDay(today, { returned: [...others, taskId] })
        settleDay(db, today, now)
      }
      const ids = suggest(db.readTasks(), db.readDays().find((item) => item.id === today)!, today).map((item) => item.task.id)
      if (!ids.includes(taskId)) throw Error('That task isn’t one of the suggestions.')
      db.updateDay(today, { suggested: orderSuggestions(ids, taskId, before) })
      return task
    },
  ),
}
