import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { bottom, nextCode } from '../domains/tasks.domain.ts'
import { settleDay } from '../settle.ts'
export const addMany = {
  id: 'addMany',
  title: 'Add several tasks',
  purpose: 'Write down several things at once, each with its own day, length and time. One undo takes them all back.',
  ...operation(
    [
      'createTask',
      'readDays',
      'readEntries',
      'readTasks',
      'readIntervals',
      'readPreferences',
      'createEntry',
      'updateEntry',
      'deleteEntry',
    ],
    (db, { items, now, today }: Requests['addMany']) => {
      const added = items.map(({ title, estimate = null, scheduledDate = null }) => {
        const tasks = db.readTasks()
        return db.createTask({
          code: nextCode(tasks, 'TSK'),
          projectId: null,
          title,
          notes: '',
          status: 'todo',
          quadrant: null,
          priority: null,
          position: bottom(tasks),
          estimate,
          actual: null,
          scheduledDate,
          dueDate: null,
          followUpOn: null,
          replied: false,
          todos: [],
          created: now,
          completed: null,
          cancelReason: '',
          picture: null,
          updated: now,
          deleted: null,
        })
      })
      settleDay(db, today, now)
      // A time is kept on the item in today's stack, so only a task for today can have one.
      items.forEach(({ pinnedAt = null }, i) => {
        if (pinnedAt === null) return
        const entry = db.readEntries().find((item) => item.taskId === added[i].id && item.dayId === today)
        if (entry) db.updateEntry(entry.id, { pinnedAt })
      })
      settleDay(db, today, now)
      return added
    },
  ),
}
