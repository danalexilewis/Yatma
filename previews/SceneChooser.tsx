import { useState } from 'react'
import { SceneChooser } from '../components/SceneChooser.tsx'
import { Page } from '../components/internal/Page.tsx'
import type { Scene } from '../schema.ts'

// Strata previews the four views, with Forest chosen.
export function Preview() {
  const [scene, setScene] = useState<Scene>('forest')
  return (
    <Page>
      <SceneChooser value={scene} onChange={setScene} />
    </Page>
  )
}
