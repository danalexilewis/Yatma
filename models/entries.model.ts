import { z } from 'zod'
export const tableId = 'entries'
const id = z.string().min(1)
// One item in a day's stack: a task, an activity such as clearing email, or a break.
export const entriesTable = z.strictObject({
  id,
  dayId: z.iso.date(),
  kind: z.enum(['task', 'activity', 'break']),
  taskId: id.nullable(),
  title: z.string().trim().min(1).max(200),
  minutes: z.int().min(1).max(1440),
  position: z.number(),
  status: z.enum(['pending', 'done', 'removed', 'deferred', 'skipped']),
  // The item an automatic break follows. Null for everything else, and for a break once
  // somebody has changed it.
  afterId: id.nullable(),
  // Comes before the day's work, such as ten quiet minutes.
  preparation: z.boolean(),
  // Brought over from the day before.
  carried: z.boolean(),
  // The moment it is held to, such as a call at 2 pm. Null when it follows the stack's order.
  // Added in version 1.3.0.
  pinnedAt: z.int().nullable().default(null),
})
