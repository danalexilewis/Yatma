import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { newDay } from '../domains/today.domain.ts'
import { suggest } from '../domains/review.domain.ts'
export const listSuggestions = {
  id: 'listSuggestions',
  title: 'List suggestions',
  purpose: 'Offer tasks that might belong in today, and say why.',
  ...operation(['readTasks', 'readDays', 'readProjects'], (db, { today }: Requests['listSuggestions']) => {
    const day = db.readDays().find((item) => item.id === today) ?? newDay(today)
    const projects = db.readProjects()
    return suggest(db.readTasks(), day, today).map(({ task, why }) => ({
      task,
      why,
      project: projects.find((project) => project.id === task.projectId) ?? null,
      inToday: false,
    }))
  }),
}
