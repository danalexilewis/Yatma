import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { byPlace, isOpen, matchesSearch } from '../domains/tasks.domain.ts'
export const listTasks = {
  id: 'listTasks',
  title: 'List tasks',
  purpose: 'Show the tasks that are open, waiting on somebody, done or cancelled.',
  ...operation(
    ['readTasks', 'readProjects'],
    (db, { today, show, projectId, query }: Requests['listTasks']) => {
      const projects = db.readProjects()
      const shown = db.readTasks().filter((task) => {
        if (projectId && task.projectId !== projectId) return false
        if (!matchesSearch(task, query ?? '')) return false
        if (show === 'waiting') return isOpen(task) && task.followUpOn !== null
        if (show === 'open') return isOpen(task)
        return task.status === show
      })
      if (show === 'done') shown.sort((a, b) => (b.completed ?? 0) - (a.completed ?? 0))
      else shown.sort(byPlace)
      return shown.map((task) => ({
        task,
        project: projects.find((project) => project.id === task.projectId) ?? null,
        inToday: isOpen(task) && task.scheduledDate === today,
      }))
    },
  ),
}
