import { service } from '../client.ts'
import { RoutineForm } from '../components/RoutineForm.tsx'
import { Page } from '../components/internal/Page.tsx'

// Strata previews editing a sample routine. Saving does nothing here.
export function Preview() {
  const [routine] = service.listRoutines({})
  return (
    <Page>
      <RoutineForm routine={routine} onSave={() => ''} onCancel={() => {}} />
    </Page>
  )
}
