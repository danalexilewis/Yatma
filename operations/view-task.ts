import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { isOpen } from '../domains/tasks.domain.ts'
import { runningInterval, workedOn } from '../domains/focus.domain.ts'
export const viewTask = {
  id: 'viewTask',
  title: 'View task',
  purpose: 'Show one task, its project, and the time spent on it over every day.',
  ...operation(
    ['readTasks', 'readProjects', 'readEntries', 'readIntervals'],
    (db, { taskId, now, today }: Requests['viewTask']) => {
      const task = db.readTasks().find((item) => item.id === taskId)
      if (!task) throw Error('That task is no longer here.')
      const intervals = db.readIntervals()
      const running = runningInterval(intervals)
      const entries = db.readEntries().filter((entry) => entry.taskId === taskId)
      let worked = 0
      for (const entry of entries) worked += workedOn(entry.id, intervals, now)
      return {
        task,
        project: db.readProjects().find((project) => project.id === task.projectId) ?? null,
        inToday: isOpen(task) && task.scheduledDate === today,
        worked,
        running: entries.some((entry) => entry.id === running?.entryId),
      }
    },
  ),
}
