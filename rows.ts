import type { z } from 'zod'

// Told about each record that is about to change, and how it was before. `before` is null for
// a new one.
export type Note = (id: string, before: Record<string, unknown> | null) => void

// Reading and writing one list of records. Every model in data-access/ is built on this, so a
// record is always checked against its shape before it is stored, and every change is noted.
export function rows<T extends { id: string }>(list: T[], shape: z.ZodType<T>, gone: string, note: Note = () => {}) {
  function find(id: string) {
    const at = list.findIndex((row) => row.id === id)
    if (at < 0) throw Error(gone)
    return at
  }
  return {
    read: () => list.slice(),
    create: (fields: Omit<T, 'id'> & { id?: string }) => {
      const row = shape.parse({ id: newId(), ...fields })
      note(row.id, null)
      list.push(row)
      return row
    },
    update: (id: string, changes: Partial<Omit<T, 'id'>>) => {
      const at = find(id)
      const row = shape.parse({ ...list[at], ...changes })
      note(id, { ...list[at] })
      list[at] = row
      return row
    },
    remove: (id: string) => {
      const at = find(id)
      note(id, { ...list[at] })
      return list.splice(at, 1)[0]
    },
  }
}

function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
}
