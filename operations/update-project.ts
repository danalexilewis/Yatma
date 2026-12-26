import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { titleTaken } from '../domains/projects.domain.ts'
export const updateProject = {
  id: 'updateProject',
  title: 'Edit project',
  purpose: 'Change a project, archive it or bring it back. Its tasks stay as they are.',
  ...operation(
    ['readProjects', 'updateProject'],
    (db, { projectId, now, today, ...fields }: Requests['updateProject']) => {
      if (titleTaken(db.readProjects(), fields.title, projectId)) {
        throw Error('There is already a project called ' + fields.title + '.')
      }
      return db.updateProject(projectId, fields)
    },
  ),
}
