import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { describeProject } from '../domains/projects.domain.ts'
export const listProjects = {
  id: 'listProjects',
  title: 'List projects',
  purpose: 'Show each project, how it is getting on and what is left in it.',
  ...operation(['readProjects', 'readTasks'], (db, { today, archived }: Requests['listProjects']) => {
    const tasks = db.readTasks()
    return db
      .readProjects()
      .filter((project) => project.archived === Boolean(archived))
      .sort((a, b) => a.title.localeCompare(b.title))
      .map((project) => describeProject(project, tasks, today))
  }),
}
