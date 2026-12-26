import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
export const setBudget = {
  id: 'setBudget',
  title: 'Set time available',
  purpose: 'Say how many minutes you have for tasks today.',
  ...operation(['readDays', 'updateDay'], (db, { minutes, today }: Requests['setBudget']) => {
    if (!db.readDays().some((day) => day.id === today)) throw Error('Open today first.')
    return db.updateDay(today, { budget: minutes })
  }),
}
