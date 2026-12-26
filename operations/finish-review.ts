import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
export const finishReview = {
  id: 'finishReview',
  title: 'Finish review',
  purpose: 'Note that today\'s plan has been looked over.',
  ...operation(['readDays', 'updateDay'], (db, { today }: Requests['finishReview']) => {
    if (!db.readDays().some((day) => day.id === today)) throw Error('Open today first.')
    return db.updateDay(today, { reviewed: true })
  }),
}
