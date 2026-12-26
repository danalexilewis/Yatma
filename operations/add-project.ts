import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { prefixFor, titleTaken } from '../domains/projects.domain.ts'
export const addProject = {
  id: 'addProject',
  title: 'Add project',
  purpose: 'Start a project. Its tasks get codes made from its name.',
  ...operation(
    ['readProjects', 'createProject'],
    (db, { title, color, targetDate, description, picture }: Requests['addProject']) => {
      const projects = db.readProjects()
      if (titleTaken(projects, title)) throw Error('There is already a project called ' + title + '.')
      return db.createProject({
        title,
        color,
        targetDate,
        description,
        prefix: prefixFor(title, projects),
        archived: false,
        picture: picture ?? null,
        bookmarks: [],
      })
    },
  ),
}
