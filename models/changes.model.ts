import { z } from 'zod'
export const tableId = 'changes'
const id = z.string().min(1)
const fields = z.record(z.string(), z.unknown())
// One thing somebody did, with what it changed in each record. Undo puts that back.
export const changesTable = z.strictObject({
  id,
  label: z.string(),
  // What it was done to, such as the title of a task.
  about: z.string().default(''),
  at: z.int(),
  rows: z.array(
    z.strictObject({
      table: z.enum(['projects', 'tasks', 'days', 'entries', 'intervals', 'routines', 'preferences']),
      id,
      // For an edit, only the fields that changed. Null before a record is made, and after it
      // is deleted.
      before: fields.nullable(),
      after: fields.nullable(),
    }),
  ),
  // When and why somebody undid it.
  undone: z.strictObject({ at: z.int(), reason: z.string().trim().max(300) }).nullable().default(null),
})
