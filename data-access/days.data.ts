import type { Day, Workspace } from '../schema.ts'
import { daysTable } from '../models/days.model.ts'
import { rows, type Note } from '../rows.ts'
export const modelId = 'days'
export const modelInfo = {
  domain: 'today',
  name: 'Days',
  record: 'Day',
  references: {},
} as const
export const methods = {
  readDays: 'Read',
  createDay: 'Create',
  updateDay: 'Update',
} as const

export function daysModel(data: Workspace, note: Note) {
  const table = rows(data.days, daysTable, 'That day has not been opened.', note)
  return {
    readDays: () => table.read(),
    createDay: (fields: Day) => table.create(fields),
    updateDay: (id: string, changes: Partial<Omit<Day, 'id'>>) => table.update(id, changes),
  }
}
