import { service, today } from '../client.ts'
import { SuggestionCard } from '../components/SuggestionCard.tsx'
import { Page } from '../components/internal/Page.tsx'

// Strata previews what the sample tasks suggest for today.
export function Preview() {
  const nothing = () => {}
  return (
    <Page>
      {service.listSuggestions({ today: today() }).map((suggestion) => (
        <SuggestionCard
          key={suggestion.task.id}
          suggestion={suggestion}
          onAdd={nothing}
          onOpen={nothing}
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
