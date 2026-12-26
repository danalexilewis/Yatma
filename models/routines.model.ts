import { z } from 'zod'
export const tableId = 'routines'
const id = z.string().min(1)
// Items you often do together, ready to add to a day.
export const routinesTable = z.strictObject({
  id,
  title: z.string().trim().min(1).max(60),
  items: z
    .array(
      z.strictObject({
        kind: z.enum(['activity', 'break']),
        title: z.string().trim().min(1).max(200),
        minutes: z.int().min(1).max(1440),
        preparation: z.boolean(),
      }),
    )
    .min(1)
    .max(20),
})
