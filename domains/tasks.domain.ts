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
  ],
} as const

export const quadrants: Quadrant[] = ['do', 'schedule', 'delegate', 'eliminate']

export function isOpen(task: Task) {
  return task.status === 'todo' || task.status === 'in_progress'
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
