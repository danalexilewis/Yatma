import { today } from '../client.ts'
import { MoveMenu } from '../components/MoveMenu.tsx'
import { Page } from '../components/internal/Page.tsx'

// Strata previews the options of a suggestion.
export function Preview() {
  const nothing = () => {}
  return (
    <Page>
      <MoveMenu
        today={today()}
        first
        last={false}
        across="Add to today"
        busy={false}
        onStep={nothing}
        onAcross={nothing}
        onDay={nothing}
        onOpen={nothing}
      />
    </Page>
  )
}
