import type { Change, Workspace } from '../schema.ts'
import { changesTable } from '../models/changes.model.ts'
import { rows } from '../rows.ts'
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
  restoreRows: 'Update',
  deleteChange: 'Delete',
} as const

export function changesModel(data: Workspace) {
  const table = rows(data.changes, changesTable, 'That change can no longer be undone.')
  return {
    readChanges: () => table.read(),
    createChange: (fields: Omit<Change, 'id'>) => table.create(fields),
    // Puts records back as they were, the last one changed first.
    restoreRows: (changed: Change['rows']) => {
      for (const row of changed.toReversed()) {
        const list: { id: string }[] = data[row.table]
        const at = list.findIndex((item) => item.id === row.id)
        if (!row.before) {
          list.splice(at, 1)
          continue
        }
        const before = tables[row.table].parse(row.before)
        if (at < 0) list.push(before)
        else list[at] = before
      }
    },
    deleteChange: (id: string) => table.remove(id),
  }
}
