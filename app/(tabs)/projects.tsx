import { router } from 'expo-router'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { service, today, useWorkspace } from '../../client.ts'
import { ProjectCard } from '../../components/ProjectCard.tsx'
import { Page, TabHeader } from '../../components/internal/Page.tsx'
import { Button, Chips, Note } from '../../components/internal/parts.tsx'
import { plural } from '../../format.ts'
import { space } from '../../theme.ts'

type Show = 'active' | 'archived'
const shows: { value: Show; label: string }[] = [
  { value: 'active', label: 'Active' },
  { value: 'archived', label: 'Archived' },
]

// Projects, the third tab: work that takes several tasks.
export function Projects() {
  useWorkspace()
  const [show, setShow] = useState<Show>('active')
  const rows = service.listProjects({ today: today(), archived: show === 'archived' })
  const active = service.listProjects({ today: today() }).length
  let empty = 'Nothing is archived.'
  if (show === 'active') empty = 'A project holds tasks that lead to the same thing.'
  return (
    <>
      <TabHeader title="Projects" note={plural(active, 'active project', 'active projects')} />
      <Page>
        <Button label="New project" kind="main" onPress={() => router.push('/projects/new')} />
        <View style={styles.list}>
          <Chips label="Show" bare options={shows} value={show} onChange={setShow} />
          {rows.map((row) => (
            <ProjectCard key={row.project.id} row={row} today={today()} onOpen={() => router.push(`/projects/${row.project.id}`)} />
          ))}
          {rows.length === 0 && <Note>{empty}</Note>}
        </View>
      </Page>
    </>
  )
}

export default Projects

const styles = StyleSheet.create({ list: { gap: space.md } })
