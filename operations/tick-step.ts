import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { liveTask } from '../domains/tasks.domain.ts'
export const tickStep = {
  id: 'tickStep',
  title: 'Tick a step',
  purpose: 'Tick or untick one step of a task, without changing anything else about it.',
  ...operation(['readTasks', 'updateTask'], (db, { taskId, place, done, now }: Requests['tickStep']) => {
    const task = liveTask(db.readTasks(), taskId)
    if (!task.todos[place]) throw Error('That step is no longer there.')
    const todos = task.todos.map((step, i) => {
      if (i !== place) return step
      return { ...step, done }
    })
    return db.updateTask(taskId, { todos, updated: now })
  }),
}
