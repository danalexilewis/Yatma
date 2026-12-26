import type { Entry, Routine, RoutineItem } from '../schema.ts'
import { plainEntry, type NewEntry } from './today.domain.ts'
export const routinesDomain = {
  id: 'routines',
  name: 'Routines',
  color: '#5B4AA0',
  x: 850,
  y: 430,
  brief: 'Things done together often enough to add in one go, and how Yatma plans a day.',
  owns: ['listRoutines', 'saveRoutine', 'removeRoutine', 'loadRoutine', 'readPreferences', 'updatePreferences'],
} as const

export function titleTaken(routines: Routine[], title: string, exceptId?: string) {
  const wanted = title.trim().toLowerCase()
  return routines.some((routine) => routine.id !== exceptId && routine.title.toLowerCase() === wanted)
}

// The items of a routine as entries. What prepares you goes above the stack, the rest below.
export function routineEntries(items: RoutineItem[], dayId: string, stack: Entry[]): NewEntry[] {
  const places = stack.map((entry) => entry.position)
  const above = Math.min(0, ...places) - items.length
  const below = Math.max(0, ...places) + 1
  return items.map((item, i) => {
    const entry = plainEntry(dayId, item.kind, item.title, item.minutes)
    if (item.preparation) return { ...entry, preparation: true, position: above + i }
    return { ...entry, position: below + i }
  })
}
