import { today } from '../client.ts'
import { BrainDump } from '../components/BrainDump.tsx'
import { Page } from '../components/internal/Page.tsx'

// Strata previews the box for writing several things at once.
export function Preview() {
  return (
    <Page>
      <BrainDump today={today()} usualDay={today()} onAdd={() => ''} />
    </Page>
  )
}
