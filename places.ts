import type { Href } from 'expo-router'
import type { Project, Task } from './schema.ts'

// Everywhere Yatma can take you, for the menu at the side, the More tab and jumping.

// The parts of the settings. Each has an address of its own, such as /settings?section=sound.
export const settingsSections = [
  { id: 'appearance', title: 'Appearance', about: 'Light or dark, and its colour' },
  { id: 'sound', title: 'Focus and sound', about: 'What is behind Focus, and what you hear' },
  { id: 'reminders', title: 'Reminders', about: 'When time is up, and when to review' },
  { id: 'day', title: 'Your day', about: 'Breaks, and how long a task gets' },
  { id: 'device', title: 'This device', about: 'Where your tasks are kept' },
] as const
export type SettingsSection = (typeof settingsSections)[number]['id']

// An address with no section, or one that isn't there, opens the first.
export function sectionFor(id: string | undefined): SettingsSection {
  return settingsSections.find((section) => section.id === id)?.id ?? 'appearance'
}

export type Place = { id: string; href: Href; title: string; about: string }

export const places: Place[] = [
  { id: 'today', href: '/', title: 'Today', about: 'Your stack, from the top down' },
  { id: 'tasks', href: '/tasks', title: 'Tasks', about: 'Everything there is to do' },
  { id: 'projects', href: '/projects', title: 'Projects', about: 'Work that takes several tasks' },
  { id: 'matrix', href: '/matrix', title: 'Matrix', about: 'Sort tasks by how important and how soon' },
  { id: 'review', href: '/review', title: 'Review the day', about: 'Fit today to the time you have' },
  { id: 'focus', href: '/focus', title: 'Focus', about: 'One thing at a time, against its clock' },
  { id: 'routines', href: '/routines', title: 'Routines', about: 'Things you do together, added in one go' },
  { id: 'changes', href: '/changes', title: 'Recent changes', about: 'See what you did today, and undo any of it' },
  { id: 'settings', href: '/settings', title: 'Settings', about: 'Colours, sound, breaks and times' },
]

export const newTask: Place = { id: 'new', href: '/tasks?new=1', title: 'New task', about: 'Write down something to do' }

export function placeCalled(id: string) {
  const place = places.find((item) => item.id === id)
  if (!place) throw Error('No place called ' + id)
  return place
}

const MOST = 30

type Row = { task: Task; project: Project | null }

// What to offer while somebody types where they want to go. Before that, it is the places and the
// projects under way: a list of every task would only be in the way.
export function findPlaces(query: string, projects: Project[], rows: Row[]): Place[] {
  const wanted = query.trim().toLowerCase()
  const known: Place[] = [...places, newTask]
  for (const { id, title } of projects) {
    known.push({ id: 'project-' + id, href: `/projects/${id}`, title, about: 'Project' })
  }
  if (wanted === '') return known.slice(0, MOST)

  for (const { id, title, about } of settingsSections) {
    known.push({ id: 'settings-' + id, href: `/settings?section=${id}`, title, about: 'Settings · ' + about })
  }
  for (const { task, project } of rows) {
    const about = ['Task', task.code]
    if (project) about.push(project.title)
    if (task.status === 'done') about.push('Done')
    if (task.status === 'cancelled') about.push('Cancelled')
    known.push({ id: 'task-' + task.id, href: `/tasks/${task.id}`, title: task.title, about: about.join(' · ') })
  }
  const found = known.filter((place) => (place.title + ' ' + place.about).toLowerCase().includes(wanted))
  // Names that begin with the words come first, then names that have them, then the rest.
  return found.toSorted((a, b) => rank(a, wanted) - rank(b, wanted)).slice(0, MOST)
}

function rank({ title }: Place, wanted: string) {
  const place = title.toLowerCase().indexOf(wanted)
  if (place === 0) return 0
  if (place > 0) return 1
  return 2
}
