import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
export const readPreferences = {
  id: 'readPreferences',
  title: 'Read preferences',
  purpose: 'Show how Yatma plans your day.',
  ...operation(['readPreferences'], (db, _: Requests['readPreferences']) => {
    return db.readPreferences()[0]
  }),
}
