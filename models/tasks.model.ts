import { z } from 'zod'
export const tableId = 'tasks'
const id = z.string().min(1)
const day = z.iso.date()
const minutes = z.int().min(1).max(1440)
// One thing to do. `code`, such as SAM-001, never changes, even if the task changes project.
export const tasksTable = z.strictObject({
  id,
  code: z.string().regex(/^[A-Z]{2,4}-\d{3,}$/),
  projectId: id.nullable(),
  title: z.string().trim().min(1).max(200),
  notes: z.string().trim().max(2000),
  status: z.enum(['todo', 'in_progress', 'done', 'cancelled']),
  // Its place on the matrix. Null until somebody sorts it.
  quadrant: z.enum(['do', 'schedule', 'delegate', 'eliminate']).nullable(),
  priority: z.enum(['high', 'medium', 'low']).nullable(),
  // Where it comes in the list. The lowest is first.
  position: z.number(),
  estimate: minutes.nullable(),
  // How long it really took. Only a finished task has one.
  actual: minutes.nullable(),
  scheduledDate: day.nullable(),
  dueDate: day.nullable(),
  // When to look again at something somebody else has to answer.
  followUpOn: day.nullable(),
  replied: z.boolean(),
  todos: z.array(z.strictObject({ text: z.string().trim().min(1).max(200), done: z.boolean() })).max(50),
  created: z.int(),
  completed: z.int().nullable(),
  cancelReason: z.string().trim().max(300),
  // The address of a picture to show with it.
  picture: z.string().max(2048).regex(/^https:\/\/[^\s/]+(\/\S*)?$/).nullable().default(null),
  // When it last changed, and when it was deleted. A deleted task can be brought back.
  updated: z.int().default(0),
  deleted: z.int().nullable().default(null),
})
