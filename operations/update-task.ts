import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { liveTask } from '../domains/tasks.domain.ts'
import { settleDay } from '../settle.ts'
export const updateTask = {
  id: 'updateTask',
  title: 'Edit task',
  purpose: 'Change a task\'s title, notes, project, priority, estimate, due date, picture or steps.',
  ...operation(
    [
      'readProjects',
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
    (db, { taskId, now, today, ...fields }: Requests['updateTask']) => {
      if (fields.projectId && !db.readProjects().some((project) => project.id === fields.projectId)) {
        throw Error('That project is no longer here.')
      }
      liveTask(db.readTasks(), taskId)
      const task = db.updateTask(taskId, { ...fields, updated: now })
      for (const entry of db.readEntries()) {
        if (entry.taskId === taskId && entry.status === 'pending' && entry.title !== task.title) {
          db.updateEntry(entry.id, { title: task.title })
        }
      }
      settleDay(db, today, now)
      return task
    },
  ),
}
