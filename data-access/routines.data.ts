import type { Routine, Workspace } from '../schema.ts'
import { routinesTable } from '../models/routines.model.ts'
import { rows, type Note } from '../rows.ts'
export const modelId = 'routines'
export const modelInfo = {
  domain: 'routines',
  name: 'Routines',
  record: 'Routine',
  references: {},
} as const
export const methods = {
  readRoutines: 'Read',
  createRoutine: 'Create',
  updateRoutine: 'Update',
  deleteRoutine: 'Delete',
} as const

export function routinesModel(data: Workspace, note: Note) {
  const table = rows(data.routines, routinesTable, 'That routine is no longer here.', note)
  return {
    readRoutines: () => table.read(),
    createRoutine: (fields: Omit<Routine, 'id'>) => table.create(fields),
    updateRoutine: (id: string, changes: Partial<Omit<Routine, 'id'>>) => table.update(id, changes),
    deleteRoutine: (id: string) => table.remove(id),
  }
}
