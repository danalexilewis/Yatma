import type { Change } from '../schema.ts'
export const historyDomain = {
  id: 'history',
  name: 'History',
  color: '#4A5260',
  x: 1180,
  y: 260,
  brief: 'What was just done, so it can be undone.',
  owns: ['readLastChange', 'undoChange'],
} as const

// How many changes can be undone, one after another.
export const MOST_CHANGES = 20

// The newest change. Changes are undone in turn, so an older one never overwrites a newer one.
export function latest(changes: Change[]) {
  return changes[changes.length - 1]
}
