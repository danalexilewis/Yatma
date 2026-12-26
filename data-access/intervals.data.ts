import type { Interval, Workspace } from '../schema.ts'
import { intervalsTable } from '../models/intervals.model.ts'
import { rows, type Note } from '../rows.ts'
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
  correctInterval: 'Update',
  deleteInterval: 'Delete',
} as const

// Time spent is a fact, so it isn't noted and undo doesn't take it away. A correction is
// something a person decided, so that is noted.
export function intervalsModel(data: Workspace, note: Note) {
  const gone = 'That time is no longer here.'
  const table = rows(data.intervals, intervalsTable, gone)
  const noted = rows(data.intervals, intervalsTable, gone, note)
  return {
    readIntervals: () => table.read(),
    createInterval: (fields: Omit<Interval, 'id'>) => table.create(fields),
    updateInterval: (id: string, changes: Partial<Omit<Interval, 'id'>>) => table.update(id, changes),
    correctInterval: (id: string, corrected: number | null) => noted.update(id, { corrected }),
    deleteInterval: (id: string) => table.remove(id),
  }
}
