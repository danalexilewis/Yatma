import { FinishCard } from '../components/FinishCard.tsx'
import { Page } from '../components/internal/Page.tsx'

// Strata previews a task the clock counted 35 minutes for.
export function Preview() {
  return (
    <Page>
      <FinishCard title="Write labels for the tomato seedlings" counted={35} onFinish={() => {}} onCancel={() => {}} />
    </Page>
  )
}
