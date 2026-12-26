import { useState } from 'react'
import { LoadMeter } from '../components/LoadMeter.tsx'
import { Page } from '../components/internal/Page.tsx'

// Strata previews three hours of tasks. Give the day less than that to see it overfill.
export function Preview() {
  const [budget, setBudget] = useState(240)
  const planned = 180
  return (
    <Page>
      <LoadMeter load={{ planned, budget, left: budget - planned }} onBudget={setBudget} />
    </Page>
  )
}
