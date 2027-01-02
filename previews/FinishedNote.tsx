import { useState } from 'react'
import { FinishedNote } from '../components/FinishedNote.tsx'
import { Page } from '../components/internal/Page.tsx'

// Strata previews what shows after a task is finished.
export function Preview() {
  const [took, setTook] = useState<number | null>(25)
  return (
    <Page>
      <FinishedNote
        title="Compare three quotes for insulation"
        took={took}
        onTook={(minutes) => {
          setTook(minutes)
          return ''
        }}
        onClose={() => {}}
      />
    </Page>
  )
}
