import type { Entry, Workspace } from '../schema.ts'
import { entriesTable } from '../models/entries.model.ts'
import { rows, type Note } from '../rows.ts'
export const modelId = 'entries'
export const modelInfo = {
  domain: 'today',
  name: 'Entries',
  record: 'Entry',
  references: { dayId: 'days.id', taskId: 'tasks.id' },
} as const
export const methods = {
  readEntries: 'Read',
  createEntry: 'Create',
  updateEntry: 'Update',
  deleteEntry: 'Delete',
} as const

export function entriesModel(data: Workspace, note: Note) {
  const table = rows(data.entries, entriesTable, 'That item is no longer in the stack.', note)
  return {
    readEntries: () => table.read(),
    createEntry: (fields: Omit<Entry, 'id'>) => table.create(fields),
    updateEntry: (id: string, changes: Partial<Omit<Entry, 'id'>>) => table.update(id, changes),
    deleteEntry: (id: string) => table.remove(id),
  }
}
