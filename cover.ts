import type { Project, Task } from './schema.ts'

// The first web page a task mentions, or undefined.
export function linkIn(task: Pick<Task, 'title' | 'notes'>) {
  const found = (task.title + ' ' + task.notes).match(/https:\/\/[^\s<>"']+/i)
  const address = found?.[0].replace(/[.,;:!?)\]}]+$/, '')
  if (address && URL.canParse(address)) return address
}

// The pictures a cover may show, best first. When one won't load, the next is tried. After the
// last, Yatma draws one.
export function picturesFor(task: Task | null, project: Project | null, pagePicture: string | null) {
  const list: string[] = []
  if (task?.picture) list.push(task.picture)
  if (task && pagePicture) list.push(pagePicture)
  const link = task && linkIn(task)
  // A site's own icon. Asking the site itself means no other company hears about it.
  if (link) list.push(new URL('/apple-touch-icon.png', link).href, new URL('/favicon.ico', link).href)
  if (project?.picture) list.push(project.picture)
  return list
}

// The picture a web page asks to be shown with, from its HTML.
export function pictureInPage(html: string, address: string) {
  for (const [tag] of html.matchAll(/<meta\s[^>]*>/gi)) {
    if (!/(property|name)\s*=\s*["'](og:image|twitter:image)["']/i.test(tag)) continue
    const content = tag.match(/content\s*=\s*["']([^"']+)["']/i)?.[1].replaceAll('&amp;', '&')
    if (!content || !URL.canParse(content, address)) continue
    const picture = new URL(content, address)
    if (picture.protocol === 'https:') return picture.href
  }
  return null
}

// A number from a piece of text, always the same for the same text.
export function numberFrom(text: string) {
  let hash = 0
  for (const letter of text) hash = (hash * 33 + letter.charCodeAt(0)) >>> 0
  return hash
}

export function initials(title: string) {
  const words = title.split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  return words
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join('')
}
