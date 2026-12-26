import { service, today } from '../client.ts'
import { BulkBar } from '../components/BulkBar.tsx'
import { Page } from '../components/internal/Page.tsx'

// Strata previews the bar with three tasks chosen.
export function Preview() {
  const nothing = () => {}
  const projects = service.listProjects({ today: today() }).map((row) => row.project)
  return (
    <Page>
      <BulkBar
        count={3}
        all={false}
        projects={projects}
        today={today()}
        deleted={false}
        problem=""
        onAll={nothing}
        onNone={nothing}
        onChange={nothing}
        onDelete={nothing}
        onRestore={nothing}
      />
    </Page>
  )
}
