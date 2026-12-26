import { at, service } from '../client.ts'
import { PlannedCard } from '../components/PlannedCard.tsx'
import { Page } from '../components/internal/Page.tsx'

// Strata previews the first tasks in today's sample stack, as the review shows them.
export function Preview() {
  const nothing = () => {}
  const tasks = service.viewDay(at()).stack.filter((item) => item.entry.kind === 'task')
  return (
    <Page>
      {tasks.slice(0, 3).map((item) => (
        <PlannedCard
          key={item.entry.id}
          item={item}
          onResize={nothing}
          onRemove={nothing}
          open={false}
          onToggle={nothing}
          onStep={nothing}
          right={[]}
          left={[]}
          swiped={false}
          onSwipe={nothing}
        />
      ))}
    </Page>
  )
}
