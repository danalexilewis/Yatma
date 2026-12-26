import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { forecast, loadOf, newDay, stackOf } from '../domains/today.domain.ts'
import { runningInterval, workedOn } from '../domains/focus.domain.ts'
export const viewDay = {
  id: 'viewDay',
  title: 'View today',
  purpose: 'Show the stack with a time for each item, what is finished, and how full the day is.',
  ...operation(
    ['readDays', 'readEntries', 'readTasks', 'readProjects', 'readIntervals'],
    (db, { now, today }: Requests['viewDay']) => {
      const day = db.readDays().find((item) => item.id === today) ?? newDay(today)
      const entries = db.readEntries().filter((entry) => entry.dayId === today)
      const intervals = db.readIntervals()
      const tasks = db.readTasks()
      const projects = db.readProjects()
      const stack = stackOf(entries, today)
      const running = runningInterval(intervals)
      // A deleted task takes what was finished with it, until it is brought back.
      const isDeleted = (taskId: string | null) => tasks.some((task) => task.id === taskId && task.deleted !== null)
      return {
        day,
        stack: forecast(stack, intervals, now).map((placed) => {
          const task = tasks.find((item) => item.id === placed.entry.taskId)
          return {
            ...placed,
            task: task ?? null,
            project: projects.find((item) => item.id === task?.projectId) ?? null,
          }
        }),
        finished: entries
          .filter((entry) => entry.status === 'done' && !isDeleted(entry.taskId))
          .map((entry) => ({ entry, worked: workedOn(entry.id, intervals, now) })),
        running: stack.find((entry) => entry.id === running?.entryId)?.id ?? null,
        load: loadOf(stack, day),
      }
    },
  ),
}
