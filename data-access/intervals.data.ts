import type { Interval, Workspace } from '../schema.ts'
import { intervalsTable } from '../models/intervals.model.ts'
import { rows } from '../rows.ts'
export const modelId = 'intervals'
export const modelInfo = {
  domain: 'focus',
  name: 'Intervals',
  record: 'Interval',
  references: { entryId: 'entries.id' },
} as const
export const methods = {
  readIntervals: 'Read',
  createInterval: 'Create',
  updateInterval: 'Update',
  deleteInterval: 'Delete',
} as const

// Time spent is a fact, so it isn't noted and undo doesn't take it away.
export function intervalsModel(data: Workspace) {
  const table = rows(data.intervals, intervalsTable, 'That clock has already stopped.')
  return {
    readIntervals: () => table.read(),
    createInterval: (fields: Omit<Interval, 'id'>) => table.create(fields),
    updateInterval: (id: string, changes: Partial<Omit<Interval, 'id'>>) => table.update(id, changes),
    deleteInterval: (id: string) => table.remove(id),
  }
}
