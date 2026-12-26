import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
export const replyReceived = {
  id: 'replyReceived',
  title: 'Reply received',
  purpose: 'Note that somebody answered. The task goes to the top of the suggestions.',
  ...operation(['readTasks', 'updateTask'], (db, { taskId }: Requests['replyReceived']) => {
    const task = db.readTasks().find((item) => item.id === taskId)
    if (!task) throw Error('That task is no longer here.')
    if (task.followUpOn === null) throw Error('This task isn’t waiting on anybody.')
    return db.updateTask(taskId, { followUpOn: null, replied: true })
  }),
}
