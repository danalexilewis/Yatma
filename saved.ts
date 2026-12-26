import { whatChanged } from './domains/history.domain.ts'
import { workspace as workspaceSchema, tables, type Workspace } from './schema.ts'

// How version 1.0.0 kept a change: each record as it was before, and not how it was after.
type OldRow = { table: 'projects' | 'tasks' | 'days' | 'entries' | 'routines' | 'preferences'; id: string; before: Record<string, unknown> | null }
type OldChange = { rows: OldRow[] }

// Reads a saved workspace. One from an earlier version gets the fields it is missing.
export function readSaved(text: string): Workspace {
  const saved = JSON.parse(text)
  const changes: OldChange[] = saved.changes
  if (!changes.some((change) => change.rows.some((row) => !('after' in row)))) return workspaceSchema.parse(saved)
  const records = workspaceSchema.parse({ ...saved, changes: [] })
  return workspaceSchema.parse({ ...records, changes: withAfter(changes, records) })
}

// Works out how each record was after each change, by going back through them from now.
function withAfter(changes: OldChange[], records: Workspace) {
  const past = structuredClone(records)
  const done = []
  for (const change of changes.toReversed()) {
    const notes = change.rows.map((row) => {
      if (!row.before) return row
      return { ...row, before: { ...tables[row.table].parse(row.before) } }
    })
    done.unshift({ ...change, rows: whatChanged(notes, past) })
    for (const { table, id, before } of notes.toReversed()) {
      const list: { id: string }[] = past[table]
      const at = list.findIndex((record) => record.id === id)
      if (at >= 0) list.splice(at, 1)
      if (before) list.push({ ...before, id })
    }
  }
  return done
}
