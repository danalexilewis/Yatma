import { AddTask } from '../components/AddTask.tsx'
import { Page } from '../components/internal/Page.tsx'

// Strata previews the line for a new task. Adding does nothing here.
export function Preview() {
  return (
    <Page>
      <AddTask onAdd={() => ''} />
    </Page>
  )
}
