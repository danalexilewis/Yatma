import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { bottom, nextCode } from '../domains/tasks.domain.ts'
import { settleDay } from '../settle.ts'
export const addTask = {
  id: 'addTask',
  title: 'Add task',
  purpose: 'Write down something to do. Give it a day to put it straight in the stack.',
  ...operation(
    [
      'readProjects',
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
    (db, { title, projectId = null, estimate = null, scheduledDate = null, now, today }: Requests['addTask']) => {
      const project = db.readProjects().find((item) => item.id === projectId)
      if (projectId && !project) throw Error('That project is no longer here.')
      const tasks = db.readTasks()
      const task = db.createTask({
        code: nextCode(tasks, project?.prefix ?? 'TSK'),
        projectId,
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
      settleDay(db, today, now)
      return task
    },
  ),
}
