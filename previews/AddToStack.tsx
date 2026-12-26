import { AddToStack } from '../components/AddToStack.tsx'
import { Page } from '../components/internal/Page.tsx'

// Strata previews the form. Adding does nothing here.
export function Preview() {
  return (
    <Page>
      <AddToStack usual={30} onAdd={() => ''} />
    </Page>
  )
}
