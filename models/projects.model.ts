import { z } from 'zod'
export const tableId = 'projects'
const id = z.string().min(1)
// A piece of work with several tasks. `prefix` starts the code of each task added to it.
export const projectsTable = z.strictObject({
  id,
  title: z.string().trim().min(1).max(80),
  prefix: z.string().regex(/^[A-Z]{2,4}$/),
  color: z.string().regex(/^#[0-9A-F]{6}$/i),
  targetDate: z.iso.date().nullable(),
  description: z.string().trim().max(2000),
  archived: z.boolean(),
})
