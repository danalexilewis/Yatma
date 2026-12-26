import { useState } from 'react'
import { LookChooser } from '../components/LookChooser.tsx'
import { LookOf } from '../components/internal/look.tsx'
import { Page } from '../components/internal/Page.tsx'
import type { Look } from '../look.ts'

// Strata previews the choice in dark violet. Choosing changes only this preview.
export function Preview() {
  const [look, setLook] = useState<Look>({ mode: 'dark', accent: 'violet' })
  let shown: 'light' | 'dark' = 'light'
  if (look.mode === 'dark') shown = 'dark'
  return (
    <LookOf mode={shown} accent={look.accent}>
      <Page>
        <LookChooser look={look} onChange={(changes) => setLook({ ...look, ...changes })} />
      </Page>
    </LookOf>
  )
}
