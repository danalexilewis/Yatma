import { service } from '../client.ts'
import { RoutineCard } from '../components/RoutineCard.tsx'
import { Page } from '../components/internal/Page.tsx'

// Strata previews the routine that starts each day in the samples.
export function Preview() {
  const [routine] = service.listRoutines({})
  const nothing = () => {}
  return (
    <Page>
      <RoutineCard routine={routine} opening onLoad={nothing} onEdit={nothing} onOpening={nothing} onRemove={nothing} />
    </Page>
  )
}
