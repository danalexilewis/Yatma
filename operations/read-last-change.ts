import { operation } from '../data-access.ts'
import type { Requests } from '../contracts.ts'
import { latest } from '../domains/history.domain.ts'
export const readLastChange = {
  id: 'readLastChange',
  title: 'Read last change',
  purpose: 'Show the last thing that can be undone.',
  ...operation(['readChanges'], (db, _: Requests['readLastChange']) => {
    const change = latest(db.readChanges())
    if (!change) return null
    return { id: change.id, label: change.label, about: change.about, at: change.at }
  }),
}
