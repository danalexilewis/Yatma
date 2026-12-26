import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { isDue, isOpen, isScheduled, matchesSearch, sortTasks } from '../domains/tasks.domain.ts'
export const listTasks = {
  id: 'listTasks',
  title: 'List tasks',
  purpose: 'Show the tasks that are open, waiting, done, cancelled or deleted, in the order you choose.',
  ...operation(
    ['readTasks', 'readProjects'],
    (db, { today, show, projectId, scheduled, due, sort, query }: Requests['listTasks']) => {
      const projects = db.readProjects()
      const found = db.readTasks().filter((task) => {
        // A project of null asks for the tasks without one.
        if (projectId !== undefined && task.projectId !== projectId) return false
        if (scheduled && !isScheduled(task, scheduled, today)) return false
        if (due && !isDue(task, due, today)) return false
        if (!matchesSearch(task, query ?? '')) return false
        if (show === 'deleted') return task.deleted !== null
        if (task.deleted !== null) return false
        if (show === 'all') return true
        if (show === 'waiting') return isOpen(task) && task.followUpOn !== null
        if (show === 'open') return isOpen(task)
        return task.status === show
      })
      let shown = sortTasks(found, sort ?? 'yours', today)
      if (!sort && show === 'done') shown = found.toSorted((a, b) => (b.completed ?? 0) - (a.completed ?? 0))
      if (!sort && show === 'deleted') shown = found.toSorted((a, b) => (b.deleted ?? 0) - (a.deleted ?? 0))
      return shown.map((task) => ({
        task,
        project: projects.find((project) => project.id === task.projectId) ?? null,
        inToday: isOpen(task) && task.scheduledDate === today,
      }))
    },
  ),
}
