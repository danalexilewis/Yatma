import { daysBetween } from '../calendar.ts'
import type { Project, Task } from '../schema.ts'
import { isOpen } from './tasks.domain.ts'
export const projectsDomain = {
  id: 'projects',
  name: 'Projects',
  color: '#2255A7',
  x: 90,
  y: 430,
  brief: 'Work that takes several tasks, and how each piece is getting on.',
  owns: ['listProjects', 'viewProject', 'addProject', 'updateProject', 'saveBookmark', 'removeBookmark'],
} as const

export type Health = 'No tasks yet' | 'Complete' | 'Needs attention' | 'Due soon' | 'Needs dates' | 'On track'

// How a project is getting on, from its dates and the tasks still open.
export function healthOf(project: Project, tasks: Task[], today: string): Health {
  const kept = tasks.filter((task) => task.status !== 'cancelled' && task.deleted === null)
  if (kept.length === 0) return 'No tasks yet'
  const open = kept.filter(isOpen)
  if (open.length === 0) return 'Complete'
  const dates = open.flatMap((task) => task.dueDate ?? [])
  if (project.targetDate) dates.push(project.targetDate)
  if (dates.some((day) => day < today)) return 'Needs attention'
  if (dates.some((day) => daysBetween(today, day) <= 7)) return 'Due soon'
  if (dates.length === 0) return 'Needs dates'
  return 'On track'
}

export function titleTaken(projects: Project[], title: string, exceptId?: string) {
  const wanted = title.trim().toLowerCase()
  return projects.some((project) => project.id !== exceptId && project.title.toLowerCase() === wanted)
}

// Three letters from the title, changed at the end until no other project has them.
export function prefixFor(title: string, projects: Project[]) {
  const letters = title.normalize('NFD').toUpperCase().replace(/[^A-Z]/g, '')
  const start = (letters + 'XXX').slice(0, 3)
  const taken = new Set(['TSK', ...projects.map((project) => project.prefix)])
  if (!taken.has(start)) return start
  for (const letter of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
    if (!taken.has(start + letter)) return start + letter
  }
  throw Error('Choose a different title. Too many projects start with ' + start + '.')
}

export function describeProject(project: Project, tasks: Task[], today: string) {
  const mine = tasks.filter((task) => task.projectId === project.id && task.deleted === null)
  return {
    project,
    health: healthOf(project, mine, today),
    open: mine.filter(isOpen).length,
    done: mine.filter((task) => task.status === 'done').length,
  }
}

export const MOST_BOOKMARKS = 30

// Reads an address somebody typed. One without https:// gets it. Undefined when it isn't one.
export function readAddress(text: string) {
  let typed = text.trim()
  if (!/^[a-z][a-z0-9+.-]*:/i.test(typed)) typed = 'https://' + typed
  if (!URL.canParse(typed)) return
  const url = new URL(typed)
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return
  if (!url.hostname.includes('.') || url.username !== '' || url.password !== '') return
  if (url.href.length > 2048) return
  return url.href
}
