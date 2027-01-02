import { at, service, today } from '../client.ts'
import { StackMenu } from '../components/StackMenu.tsx'
import { Page } from '../components/internal/Page.tsx'

// Strata previews the options for the first task in today's sample stack.
export function Preview() {
  const item = service.viewDay(at()).stack.find((one) => one.entry.kind === 'task')
  if (!item) return null
  const nothing = () => {}
  return (
    <Page>
      <StackMenu
        item={item}
        today={today()}
        first={false}
        last={false}
        problem=""
        onPlay={nothing}
        onPause={nothing}
        onMove={nothing}
        onResize={nothing}
        onLater={nothing}
        onDefer={nothing}
        onPin={() => {}}
        onRemove={nothing}
        onOpen={nothing}
      />
    </Page>
  )
}
