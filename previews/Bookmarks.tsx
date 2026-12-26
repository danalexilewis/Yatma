import { Bookmarks } from '../components/Bookmarks.tsx'
import { Page } from '../components/internal/Page.tsx'

// Strata previews two bookmarks.
export function Preview() {
  const bookmarks = [
    { title: 'Shed plans', url: 'https://example.com/plans' },
    { title: 'Insulation guide', url: 'https://example.org/insulation' },
  ]
  return (
    <Page>
      <Bookmarks bookmarks={bookmarks} onSave={() => ''} onRemove={() => ''} />
    </Page>
  )
}
