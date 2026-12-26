import { router, Stack, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { at, attempt, change, service, today, useWorkspace } from '../../client.ts'
import { AddTask } from '../../components/AddTask.tsx'
import { Bookmarks } from '../../components/Bookmarks.tsx'
import { TaskRow } from '../../components/TaskRow.tsx'
import { Cover } from '../../components/internal/Cover.tsx'
import { Page } from '../../components/internal/Page.tsx'
import { Button, Chips, Note, Problem, Section } from '../../components/internal/parts.tsx'
import type { Results } from '../../contracts.ts'
import { dayInWords } from '../../format.ts'
import { colors, space } from '../../theme.ts'

type Show = 'open' | 'done'
const shows: { value: Show; label: string }[] = [
  { value: 'open', label: 'Open' },
  { value: 'done', label: 'Done' },
]

// One project and its tasks.
export function ProjectDetail() {
  useWorkspace()
  const { id } = useLocalSearchParams<{ id: string }>()
  const [show, setShow] = useState<Show>('open')
  const [problem, setProblem] = useState('')
  const view = find(id)
  if (!view) return <Gone />
  const { project, health, open, done } = view
  const rows = service.listTasks({ today: today(), show, projectId: id })

  function add(title: string) {
    return attempt(() => change(() => service.addTask({ ...at(), title, projectId: id })))
  }

  function tick(taskId: string) {
    const why = attempt(() => {
      change(() => {
        if (show === 'open') service.completeTask({ ...at(), taskId })
        else service.reopenTask({ ...at(), taskId })
      })
    })
    setProblem(why)
  }

  function archive() {
    const { title, color, targetDate, description } = project
    change(() =>
      service.updateProject({ ...at(), projectId: id, title, color, targetDate, description, archived: !project.archived }),
    )
  }

  let archiveLabel = 'Archive'
  if (project.archived) archiveLabel = 'Bring back'
  let empty = 'Nothing finished yet.'
  if (show === 'open') empty = 'No open tasks.'
  return (
    <Page>
      <Stack.Screen options={{ title: project.title }} />
      <View style={styles.about}>
        <Cover project={project} />
        <Text style={styles.health}>{health}</Text>
        <Note>{progress(done, open + done, project.targetDate)}</Note>
        {project.description !== '' && <Text style={styles.body}>{project.description}</Text>}
        <View style={styles.row}>
          <Button label="Edit project" onPress={() => router.push(`/projects/new?id=${id}`)} />
          <Button label={archiveLabel} kind="quiet" onPress={archive} />
        </View>
      </View>
      <Section title="Bookmarks">
        <Bookmarks
          bookmarks={project.bookmarks}
          onSave={(title, url) => attempt(() => change(() => service.saveBookmark({ ...at(), projectId: id, title, url })))}
          onRemove={(url) => attempt(() => change(() => service.removeBookmark({ ...at(), projectId: id, url })))}
        />
      </Section>
      <Section title="Tasks">
        {!project.archived && <AddTask onAdd={add} />}
        <Chips label="Show" bare options={shows} value={show} onChange={setShow} />
        <Problem message={problem} />
        <View style={styles.list}>
          {rows.map((row) => (
            <TaskRow
              key={row.task.id}
              row={row}
              bare
              today={today()}
              onOpen={() => router.push(`/tasks/${row.task.id}`)}
              onTick={() => tick(row.task.id)}
            />
          ))}
          {rows.length === 0 && <Note>{empty}</Note>}
        </View>
      </Section>
    </Page>
  )
}

export default ProjectDetail

function find(projectId: string): Results['viewProject'] | undefined {
  try {
    return service.viewProject({ today: today(), projectId })
  } catch {
    return undefined
  }
}

function progress(done: number, total: number, targetDate: string | null) {
  let text = 'Add its first task below'
  if (total > 0) text = done + ' of ' + total + ' done'
  if (targetDate) text += ' · Due ' + dayInWords(targetDate, today())
  return text
}

function Gone() {
  return (
    <Page>
      <Section title="That project isn’t here" note="It may have been undone.">
        <Button label="Your projects" kind="main" onPress={() => router.replace('/projects')} />
      </Section>
    </Page>
  )
}

const styles = StyleSheet.create({
  about: { gap: space.sm },
  health: { fontSize: 22, lineHeight: 28, fontWeight: '700', letterSpacing: -0.3, color: colors.ink },
  body: { fontSize: 16, lineHeight: 23, color: colors.ink },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  list: { gap: space.sm },
})
