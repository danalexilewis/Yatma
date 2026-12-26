import { useState } from 'react'
import { SettingsMenu } from '../components/SettingsMenu.tsx'
import { Page } from '../components/internal/Page.tsx'
import type { SettingsSection } from '../places.ts'

// Strata previews the row of a phone above the list of a computer. They choose together.
export function Preview() {
  const [section, setSection] = useState<SettingsSection>('appearance')
  return (
    <Page>
      <SettingsMenu section={section} wide={false} onChange={setSection} />
      <SettingsMenu section={section} wide onChange={setSection} />
    </Page>
  )
}
