import { z } from 'zod'
export const tableId = 'preferences'
const id = z.string().min(1)
// How Yatma plans your day. There is one record, called 'default'.
export const preferencesTable = z.strictObject({
  id,
  automaticBreaks: z.boolean(),
  // A break comes after this much work.
  workMinutes: z.int().min(15).max(480),
  breakMinutes: z.int().min(1).max(120),
  // For a task with no estimate.
  defaultMinutes: z.int().min(1).max(480),
  // Goes into each new day by itself.
  openingRoutineId: id.nullable(),
  scene: z.enum(['quiet', 'forest', 'rain', 'ocean']),
})
