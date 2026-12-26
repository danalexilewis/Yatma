import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { liveTask } from '../domains/tasks.domain.ts'
export const replyReceived = {
  id: 'replyReceived',
  title: 'Reply received',
  purpose: 'Note that somebody answered. The task goes to the top of the suggestions.',
  ...operation(
    ['readTasks', 'updateTask', 'readDays', 'updateDay'],
    (db, { taskId, now, today }: Requests['replyReceived']) => {
      const task = liveTask(db.readTasks(), taskId)
      if (task.followUpOn === null) throw Error('This task isn’t waiting on anybody.')
      // Being answered counts for more than where it was put before.
      const day = db.readDays().find((item) => item.id === today)
      if (day?.suggested.includes(taskId)) {
        db.updateDay(today, { suggested: day.suggested.filter((id) => id !== taskId) })
      }
      return db.updateTask(taskId, { followUpOn: null, replied: true, updated: now })
    },
  ),
}
