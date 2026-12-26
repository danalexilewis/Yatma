import { useState } from 'react'
import { Checklist } from '../components/Checklist.tsx'
import { Page } from '../components/internal/Page.tsx'

// Strata previews three steps, one of them done.
export function Preview() {
  const [steps, setSteps] = useState([
    { text: 'Wool', done: true },
    { text: 'Cork', done: false },
    { text: 'Foam board', done: false },
  ])
  return (
    <Page>
      <Checklist steps={steps} onChange={setSteps} />
    </Page>
  )
}
