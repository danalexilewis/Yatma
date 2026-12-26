import { daysBetween } from '../calendar.ts'
import type { Day, Task } from '../schema.ts'
import { isOpen, pressing } from './tasks.domain.ts'
export const reviewDomain = {
  id: 'review',
  name: 'Review',
  color: '#A42F33',
  x: 470,
  y: 430,
  brief: 'Fitting the day to the time there is, and what might go in it.',
  owns: ['listSuggestions', 'suggestTask', 'setBudget', 'finishReview'],
} as const

export type Why = 'reply' | 'followUp' | 'returned' | 'carryover' | 'priority'
const order: Why[] = ['reply', 'followUp', 'returned', 'carryover', 'priority']

// Why a task might belong in today, or undefined when it doesn't.
export function whyToday(task: Task, day: Day, today: string): Why | undefined {
  if (!isOpen(task)) return
  if (task.scheduledDate !== null && task.scheduledDate >= today) return
  if (task.replied) return 'reply'
  if (task.followUpOn !== null) {
    if (task.followUpOn <= today) return 'followUp'
    // Somebody else has it until then.
    return
  }
  if (day.returned.includes(task.id)) return 'returned'
  if (task.scheduledDate !== null && daysBetween(task.scheduledDate, today) <= 7) return 'carryover'
  if (task.priority !== null || task.quadrant === 'do' || task.quadrant === 'schedule') return 'priority'
}

export function suggest(tasks: Task[], day: Day, today: string) {
  const list = tasks
    .flatMap((task) => {
      const why = whyToday(task, day, today)
      if (!why) return []
      return { task, why }
    })
    .sort((a, b) => {
      if (a.why !== b.why) return order.indexOf(a.why) - order.indexOf(b.why)
      // The most recent day first: it is the most likely to matter still.
      if (a.why === 'carryover') return (b.task.scheduledDate ?? '').localeCompare(a.task.scheduledDate ?? '')
      return pressing(a.task) - pressing(b.task) || a.task.position - b.task.position
    })
  return inYourOrder(list, day.suggested)
}

// The order somebody dragged them into. A task that has turned up since keeps the place it
// would have had.
function inYourOrder<T extends { task: Task }>(list: T[], ids: string[]) {
  const placed = ids.flatMap((id) => list.find((item) => item.task.id === id) ?? [])
  let next = 0
  return list.map((item) => {
    if (!ids.includes(item.task.id)) return item
    next += 1
    return placed[next - 1]
  })
}

// The order of the suggestions once a task is put before another, or last without one.
export function orderSuggestions(ids: string[], taskId: string, before: string | null) {
  const others = ids.filter((id) => id !== taskId)
  if (before === null || before === taskId) return [...others, taskId]
  const place = others.indexOf(before)
  if (place < 0) throw Error('The suggestions have changed. Try again.')
  return others.toSpliced(place, 0, taskId)
}
