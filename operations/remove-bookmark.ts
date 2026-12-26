import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
export const removeBookmark = {
  id: 'removeBookmark',
  title: 'Remove bookmark',
  purpose: 'Take a link off a project.',
  ...operation(
    ['readProjects', 'updateProject'],
    (db, { projectId, url }: Requests['removeBookmark']) => {
      const project = db.readProjects().find((item) => item.id === projectId)
      if (!project) throw Error('That project is no longer here.')
      const bookmarks = project.bookmarks.filter((bookmark) => bookmark.url !== url)
      if (bookmarks.length === project.bookmarks.length) throw Error('That bookmark is no longer here.')
      return db.updateProject(projectId, { bookmarks })
    },
  ),
}
