import { service, today } from '../client.ts'
import { ProjectCard } from '../components/ProjectCard.tsx'
import { Page } from '../components/internal/Page.tsx'

// Strata previews the two sample projects.
export function Preview() {
  return (
    <Page>
      {service.listProjects({ today: today() }).map((row) => (
        <ProjectCard key={row.project.id} row={row} today={today()} onOpen={() => {}} />
      ))}
    </Page>
  )
}
