import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { isOpen, liveTask, placeAfterSorting } from '../domains/tasks.domain.ts'
export const sortTask = {
  id: 'sortTask',
  title: 'Sort task',
  purpose: 'Put a task on the matrix. It moves up the list beside others as pressing.',
  ...operation(['readTasks', 'updateTask'], (db, { taskId, quadrant, now }: Requests['sortTask']) => {
    const tasks = db.readTasks()
    const task = liveTask(tasks, taskId)
    if (!isOpen(task)) throw Error('Reopen this task before you sort it.')
    return db.updateTask(taskId, {
      quadrant,
      position: placeAfterSorting(tasks, taskId, quadrant),
      updated: now,
    })
  }),
}
