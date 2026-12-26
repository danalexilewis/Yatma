import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
export const listRoutines = {
  id: 'listRoutines',
  title: 'List routines',
  purpose: 'Show your routines by name.',
  ...operation(['readRoutines'], (db, _: Requests['listRoutines']) => {
    return db.readRoutines().sort((a, b) => a.title.localeCompare(b.title))
  }),
}
