import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { describeProject } from '../domains/projects.domain.ts'
export const viewProject = {
  id: 'viewProject',
  title: 'View project',
  purpose: 'Show one project and how it is getting on.',
  ...operation(['readProjects', 'readTasks'], (db, { projectId, today }: Requests['viewProject']) => {
    const project = db.readProjects().find((item) => item.id === projectId)
    if (!project) throw Error('That project is no longer here.')
    return describeProject(project, db.readTasks(), today)
  }),
}
