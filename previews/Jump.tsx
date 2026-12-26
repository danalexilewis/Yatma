import { useState } from 'react'
import { service, today } from '../client.ts'
import { Jump } from '../components/Jump.tsx'
import { Page } from '../components/internal/Page.tsx'
import { Button, Note } from '../components/internal/parts.tsx'

// Strata previews the search, open. Choosing something says where it would go.
export function Preview() {
  const [open, setOpen] = useState(true)
  const [went, setWent] = useState('')
  return (
    <Page>
      <Button label="Jump to…" onPress={() => setOpen(true)} />
      {went !== '' && <Note>Goes to {went}.</Note>}
      <Jump
        open={open}
        projects={service.listProjects({ today: today() }).map(({ project }) => project)}
        tasks={service.listTasks({ today: today(), show: 'all' })}
        onGo={(place) => {
          setWent(place.title)
          setOpen(false)
        }}
        onClose={() => setOpen(false)}
      />
    </Page>
  )
}
