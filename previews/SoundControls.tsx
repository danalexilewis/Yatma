import { useState } from 'react'
import { SoundControls } from '../components/SoundControls.tsx'
import { Page } from '../components/internal/Page.tsx'

// Strata previews rain that a browser holds back, and rain that is playing. Neither makes a sound.
export function Preview() {
  const [sound, setSound] = useState({ volume: 0.5, muted: false })
  const controls = {
    ...sound,
    scene: 'rain' as const,
    onChange: (changes: { volume?: number; muted?: boolean }) => setSound({ ...sound, ...changes }),
    onStart: () => {},
  }
  return (
    <Page>
      <SoundControls {...controls} state="waiting" />
      <SoundControls {...controls} state="playing" />
    </Page>
  )
}
