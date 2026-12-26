import { useState } from 'react'
import { service, today } from '../client.ts'
import { noFilters, TaskFilters } from '../components/TaskFilters.tsx'
import { Page } from '../components/internal/Page.tsx'

// Strata previews the filters with the sample projects.
export function Preview() {
  const [filters, setFilters] = useState(noFilters)
  const [selecting, setSelecting] = useState(false)
  const projects = service.listProjects({ today: today() }).map((row) => row.project)
  return (
    <Page>
      <TaskFilters
        filters={filters}
        projects={projects}
        onChange={setFilters}
        selecting={selecting}
        onSelecting={() => setSelecting(!selecting)}
      />
    </Page>
  )
}
