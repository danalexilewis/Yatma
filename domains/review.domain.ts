import { daysBetween } from '../calendar.ts'
import type { Day, Task } from '../schema.ts'
import { isOpen } from './tasks.domain.ts'
export const reviewDomain = {
  id: 'review',
  name: 'Review',
  color: '#A42F33',
  x: 470,
  y: 430,
  brief: 'Fitting the day to the time there is, and what might go in it.',
  owns: ['listSuggestions', 'setBudget', 'finishReview'],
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

const urgency = { high: 0, medium: 1, low: 2 }
function pressing(task: Task) {
  if (task.priority) return urgency[task.priority]
  return 3
}

export function suggest(tasks: Task[], day: Day, today: string) {
  return tasks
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
}
