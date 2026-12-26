import { z } from 'zod'
export const tableId = 'days'
const id = z.string().min(1)
// One day's plan. Its id is the date.
export const daysTable = z.strictObject({
  id: z.iso.date(),
  // Whether the opening routine has been put in.
  opened: z.boolean(),
  // Minutes free for tasks.
  budget: z.int().min(0).max(1440),
  // The items after which somebody removed an automatic break.
  noBreakAfter: z.array(id),
  reviewed: z.boolean(),
  // Tasks taken off this day, which the review offers back.
  returned: z.array(id),
  // The tasks the review suggests, in the order somebody dragged them into.
  suggested: z.array(id).default([]),
})
