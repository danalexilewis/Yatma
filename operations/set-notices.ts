import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
export const setNotices = {
  id: 'setNotices',
  title: 'Change reminders',
  purpose: 'Say whether to tell you when time is up, and when to invite you to review the day.',
  ...operation(['readPreferences', 'updatePreferences'], (db, input: Requests['setNotices']) => {
    const [before] = db.readPreferences()
    const { timeUpNotice = before.timeUpNotice, reviewAt = before.reviewAt } = input
    return db.updatePreferences(before.id, { timeUpNotice, reviewAt })
  }),
}
