import { service, today } from '../client.ts'
import { SuggestionCard } from '../components/SuggestionCard.tsx'
import { Page } from '../components/internal/Page.tsx'

// Strata previews what the sample tasks suggest for today.
export function Preview() {
  return (
    <Page>
      {service.listSuggestions({ today: today() }).map((suggestion) => (
        <SuggestionCard key={suggestion.task.id} suggestion={suggestion} onAdd={() => {}} onOpen={() => {}} />
      ))}
    </Page>
  )
}
