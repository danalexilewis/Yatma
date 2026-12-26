import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { isOpen, placeAfterSorting } from '../domains/tasks.domain.ts'
export const sortTask = {
  id: 'sortTask',
  title: 'Sort task',
  purpose: 'Put a task on the matrix. It moves up the list beside others as pressing.',
  ...operation(['readTasks', 'updateTask'], (db, { taskId, quadrant }: Requests['sortTask']) => {
    const tasks = db.readTasks()
    const task = tasks.find((item) => item.id === taskId)
    if (!task) throw Error('That task is no longer here.')
    if (!isOpen(task)) throw Error('Reopen this task before you sort it.')
    return db.updateTask(taskId, { quadrant, position: placeAfterSorting(tasks, taskId, quadrant) })
  }),
}
