import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { settleDay } from '../settle.ts'
export const setSound = {
  id: 'setSound',
  title: 'Set the sound',
  purpose: 'Make the sound in Focus louder or quieter, or turn it off or on. Refuses when the view has no sound.',
  ...operation(
    [
      'updatePreferences',
      'readDays',
      'readEntries',
      'readTasks',
      'readIntervals',
      'readPreferences',
      'createEntry',
      'updateEntry',
      'deleteEntry',
    ],
    (db, { now, today, ...changes }: Requests['setSound']) => {
      const [before] = db.readPreferences()
      if (before.scene === 'quiet') throw Error('Choose forest, rain or ocean first. Quiet has no sound.')
      const preferences = db.updatePreferences(before.id, changes)
      settleDay(db, today, now)
      return preferences
    },
  ),
}
