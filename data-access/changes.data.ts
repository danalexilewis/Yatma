import type { Change, Workspace } from '../schema.ts'
import { changesTable } from '../models/changes.model.ts'
import { rows, type Note } from '../rows.ts'
import { tables } from '../schema.ts'
export const modelId = 'changes'
export const modelInfo = {
  domain: 'history',
  name: 'Changes',
  record: 'Change',
  references: {},
} as const
export const methods = {
  readChanges: 'Read',
  createChange: 'Create',
  updateChange: 'Update',
  restoreRows: 'Update',
  deleteChange: 'Delete',
} as const

type Table = Change['rows'][number]['table']

// How a record should be again. `fields` holds what to put back, or null to take it away.
export type Restore = { table: Table; id: string; fields: Record<string, unknown> | null }

export function changesModel(data: Workspace, noteFor: (table: Table) => Note) {
  const table = rows(data.changes, changesTable, 'That change can no longer be undone.')
  return {
    readChanges: () => table.read(),
    createChange: (fields: Omit<Change, 'id'>) => table.create(fields),
    updateChange: (id: string, changes: Partial<Omit<Change, 'id'>>) => table.update(id, changes),
    // Puts records back, in the order given.
    restoreRows: (restores: Restore[]) => {
      for (const { table: name, id, fields } of restores) {
        const list: { id: string }[] = data[name]
        const at = list.findIndex((item) => item.id === id)
        if (at < 0 && !fields) continue
        if (at < 0) {
          const row = tables[name].parse(fields)
          noteFor(name)(id, null)
          list.push(row)
          continue
        }
        const before = { ...list[at] }
        if (!fields) {
          noteFor(name)(id, before)
          list.splice(at, 1)
          continue
        }
        const row = tables[name].parse({ ...before, ...fields })
        noteFor(name)(id, before)
        list[at] = row
      }
    },
    deleteChange: (id: string) => table.remove(id),
  }
}
