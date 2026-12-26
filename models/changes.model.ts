import { z } from 'zod'
export const tableId = 'changes'
const id = z.string().min(1)
// One thing somebody did, with every record as it was before. Undo puts them back.
export const changesTable = z.strictObject({
  id,
  label: z.string(),
  at: z.int(),
  rows: z.array(
    z.strictObject({
      table: z.enum(['projects', 'tasks', 'days', 'entries', 'routines', 'preferences']),
      id,
      // Null when the change created the record.
      before: z.record(z.string(), z.unknown()).nullable(),
    }),
  ),
})
