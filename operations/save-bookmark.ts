import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { MOST_BOOKMARKS, readAddress } from '../domains/projects.domain.ts'
export const saveBookmark = {
  id: 'saveBookmark',
  title: 'Save bookmark',
  purpose: 'Keep a link with a project. The same address again replaces the old one.',
  ...operation(
    ['readProjects', 'updateProject'],
    (db, { projectId, title, url }: Requests['saveBookmark']) => {
      const project = db.readProjects().find((item) => item.id === projectId)
      if (!project) throw Error('That project is no longer here.')
      const address = readAddress(url)
      if (!address) throw Error('Type a web address, such as https://example.com.')
      const bookmark = { title: title.trim() || new URL(address).hostname, url: address }
      const place = project.bookmarks.findIndex((item) => item.url === address)
      if (place >= 0) return db.updateProject(projectId, { bookmarks: project.bookmarks.with(place, bookmark) })
      if (project.bookmarks.length >= MOST_BOOKMARKS) {
        throw Error('A project can keep ' + MOST_BOOKMARKS + ' bookmarks. Remove one first.')
      }
      return db.updateProject(projectId, { bookmarks: [...project.bookmarks, bookmark] })
    },
  ),
}
