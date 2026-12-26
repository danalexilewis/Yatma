import { today } from '../client.ts'
import { TimeList } from '../components/TimeList.tsx'
import { Page } from '../components/internal/Page.tsx'

const MINUTE = 60 * 1000

// Strata previews two stretches on a finished task, one of them corrected.
export function Preview() {
  const started = Date.now() - 90 * MINUTE
  const stretches = [
    { interval: { id: 'a', entryId: 'a', started, ended: started + 25 * MINUTE, corrected: null }, lasted: 25 * MINUTE },
    {
      interval: { id: 'b', entryId: 'a', started: started + 40 * MINUTE, ended: started + 80 * MINUTE, corrected: 15 * MINUTE },
      lasted: 15 * MINUTE,
    },
  ]
  return (
    <Page>
      <TimeList stretches={stretches} today={today()} onCorrect={() => ''} took={45} onTook={() => ''} />
    </Page>
  )
}
