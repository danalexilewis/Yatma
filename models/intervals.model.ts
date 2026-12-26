import { z } from 'zod'
export const tableId = 'intervals'
const id = z.string().min(1)
// A stretch of time spent on one item. It has no end while the clock is running.
export const intervalsTable = z.strictObject({
  id,
  entryId: id,
  started: z.int(),
  ended: z.int().nullable(),
  // Milliseconds somebody says it really was, in place of what the clock counted.
  corrected: z.int().min(0).nullable().default(null),
})
