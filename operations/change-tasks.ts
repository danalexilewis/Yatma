import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { timedTask } from '../domains/focus.domain.ts'
import { isOpen, liveTask } from '../domains/tasks.domain.ts'
import { settleDay } from '../settle.ts'
export const changeTasks = {
  id: 'changeTasks',
  title: 'Change several tasks',
  purpose: 'Give several tasks the same project, priority or day. If one can\'t change, none do.',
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
    (db, { taskIds, projectId, priority, day, now, today }: Requests['changeTasks']) => {
      if (projectId && !db.readProjects().some((project) => project.id === projectId)) {
        throw Error('That project is no longer here.')
      }
      if (day && day < today) throw Error('Choose today or a later day.')
      const timed = timedTask(db.readEntries(), db.readIntervals())
      const changed = taskIds.map((taskId) => {
        const task = liveTask(db.readTasks(), taskId)
        const fields: Partial<typeof task> = { updated: now }
        if (projectId !== undefined) fields.projectId = projectId
        if (priority !== undefined) fields.priority = priority
        if (day !== undefined) {
          if (!isOpen(task)) throw Error('Reopen “' + task.title + '” before you give it a day.')
          if (day !== today && timed === taskId) throw Error('Pause “' + task.title + '” in Today before moving it.')
          fields.scheduledDate = day
          fields.followUpOn = null
        }
        return db.updateTask(taskId, fields)
      })
      settleDay(db, today, now)
      return changed
    },
  ),
}
