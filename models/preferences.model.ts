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
  // What is behind Focus, and what it sounds like. Quiet has no sound.
  scene: z.enum(['quiet', 'forest', 'rain', 'ocean']),
  // From 0, which is silent, to 1. Added in version 1.2.0, and so is `muted`.
  volume: z.number().min(0).max(1).default(0.5),
  muted: z.boolean().default(true),
  // Whether to tell you when the running item's time is up. Added in version 1.3.0, and so is
  // `reviewAt`.
  timeUpNotice: z.boolean().default(false),
  // When to invite you to review the day, in minutes after midnight. Null asks at no time.
  reviewAt: z.int().min(0).max(1439).nullable().default(null),
})
