import { addDays, weekday } from '../calendar.ts'
import type { Quadrant, Task } from '../schema.ts'
export const tasksDomain = {
  id: 'tasks',
  name: 'Tasks',
  color: '#0B6D3C',
  x: 90,
  y: 90,
  brief: 'What there is to do, where it sits on the matrix, and when.',
  owns: [
    'listTasks',
    'viewTask',
    'addTask',
    'updateTask',
    'sortTask',
    'scheduleTask',
    'waitForReply',
    'replyReceived',
    'completeTask',
    'reopenTask',
    'cancelTask',
    'changeTasks',
    'deleteTasks',
    'restoreTasks',
    'addMany',
    'tickStep',
  ],
} as const

export const quadrants: Quadrant[] = ['do', 'schedule', 'delegate', 'eliminate']

export function isOpen(task: Task) {
  return task.deleted === null && (task.status === 'todo' || task.status === 'in_progress')
}

// Finds a task to change. A deleted one has to be brought back first.
export function liveTask(tasks: Task[], taskId: string) {
  const task = tasks.find((item) => item.id === taskId)
  if (!task) throw Error('That task is no longer here.')
  if (task.deleted !== null) throw Error('This task was deleted. Bring it back first.')
  return task
}

// Tasks being worked on come first, then the order somebody chose.
export function byPlace(a: Task, b: Task) {
  if (a.status !== b.status) {
    if (a.status === 'in_progress') return -1
    if (b.status === 'in_progress') return 1
  }
  return a.position - b.position
}

export function nextCode(tasks: Task[], prefix: string) {
  const numbers = tasks
    .filter((task) => task.code.startsWith(prefix + '-'))
    .map((task) => Number(task.code.slice(prefix.length + 1)))
  return prefix + '-' + String(Math.max(0, ...numbers) + 1).padStart(3, '0')
}

export function bottom(tasks: Task[]) {
  return Math.max(0, ...tasks.map((task) => task.position)) + 1
}

export function top(tasks: Task[]) {
  return Math.min(0, ...tasks.map((task) => task.position)) - 1
}

function rank(quadrant: Task['quadrant']) {
  if (quadrant === null) return quadrants.length
  return quadrants.indexOf(quadrant)
}

// Where a task goes in the list once it is sorted: after the last of the same quadrant, or
// before the first of a less pressing one. A task taken off the matrix goes to the bottom.
export function placeAfterSorting(tasks: Task[], taskId: string, quadrant: Task['quadrant']) {
  const others = tasks.filter((task) => isOpen(task) && task.id !== taskId).sort((a, b) => a.position - b.position)
  if (quadrant === null) return bottom(others)
  const same = others.findLastIndex((task) => task.quadrant === quadrant)
  let before = same
  if (same < 0) {
    const lower = others.findIndex((task) => rank(task.quadrant) > rank(quadrant))
    if (lower < 0) return bottom(others)
    before = lower - 1
  }
  const above = others[before]
  const below = others[before + 1]
  if (!below) return bottom(others)
  if (!above) return below.position - 1
  return (above.position + below.position) / 2
}

// Whether a search finds a task: every word starts a word in its title, code or notes.
export function matchesSearch(task: Task, query: string) {
  const words = (task.title + ' ' + task.code + ' ' + task.notes).toLowerCase().split(/[^\p{L}\p{N}]+/u)
  const wanted = query.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  return wanted.every((part) => words.some((word) => word.startsWith(part)))
}

export type When = 'today' | 'thisWeek' | 'nextWeek' | 'later'
export type Due = 'today' | 'upcoming' | 'overdue' | 'undated'
export type Sort = 'yours' | 'priority' | 'title' | 'scheduled' | 'due' | 'updated'

// Weeks run from Monday to Sunday. Later is any day after next week, or no day at all.
export function isScheduled(task: Task, when: When, today: string) {
  const day = task.scheduledDate
  const monday = addDays(today, -weekday(today))
  if (when === 'today') return day === today
  if (when === 'thisWeek') return day !== null && day >= monday && day < addDays(monday, 7)
  if (when === 'nextWeek') return day !== null && day >= addDays(monday, 7) && day < addDays(monday, 14)
  return day === null || day >= addDays(monday, 14)
}

export function isDue(task: Task, due: Due, today: string) {
  const day = task.dueDate
  if (due === 'undated') return day === null
  if (day === null) return false
  if (due === 'today') return day === today
  if (due === 'overdue') return day < today
  return day > today && day <= addDays(today, 7)
}

const urgency = { high: 0, medium: 1, low: 2 }
export function pressing(task: Task) {
  if (task.priority) return urgency[task.priority]
  return 3
}

// A task without a date comes after those that have one.
function byDate(a: string | null, b: string | null) {
  return (a ?? '9999').localeCompare(b ?? '9999')
}

function byPriority(a: Task, b: Task, today: string) {
  const isLate = (task: Task) => task.dueDate !== null && task.dueDate <= today
  if (isLate(a) !== isLate(b)) return Number(isLate(b)) - Number(isLate(a))
  return pressing(a) - pressing(b) || byDate(a.dueDate, b.dueDate) || byDate(a.scheduledDate, b.scheduledDate)
}

export function sortTasks(tasks: Task[], sort: Sort, today: string) {
  return tasks.toSorted((a, b) => {
    if (sort === 'priority') return byPriority(a, b, today) || byPlace(a, b)
    if (sort === 'title') return a.title.localeCompare(b.title) || byPlace(a, b)
    if (sort === 'scheduled') return byDate(a.scheduledDate, b.scheduledDate) || byPlace(a, b)
    if (sort === 'due') return byDate(a.dueDate, b.dueDate) || byPlace(a, b)
    if (sort === 'updated') return Math.max(b.updated, b.created) - Math.max(a.updated, a.created) || byPlace(a, b)
    return byPlace(a, b)
  })
}
