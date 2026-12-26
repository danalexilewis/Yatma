import { router } from 'expo-router'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { at, attempt, change, service, today, useWorkspace } from '../../client.ts'
import { AddTask } from '../../components/AddTask.tsx'
import { TaskRow } from '../../components/TaskRow.tsx'
import { Page, TabHeader } from '../../components/internal/Page.tsx'
import { Chips, Field, Note, Problem } from '../../components/internal/parts.tsx'
import type { Requests, Results } from '../../contracts.ts'
import { plural } from '../../format.ts'
import { space } from '../../theme.ts'

type Show = Requests['listTasks']['show']
type Row = Results['listTasks'][number]

const shows: { value: Show; label: string }[] = [
  { value: 'open', label: 'Open' },
  { value: 'waiting', label: 'Waiting' },
  { value: 'done', label: 'Done' },
  { value: 'cancelled', label: 'Cancelled' },
]
const nothing: Record<Show, string> = {
  open: 'Nothing left to do. Add a task above.',
  waiting: 'You aren’t waiting on anybody.',
  done: 'Finished tasks show here.',
  cancelled: 'Cancelled tasks show here, with why.',
}

// Tasks, the second tab: everything there is to do.
export function Tasks() {
  useWorkspace()
  const [show, setShow] = useState<Show>('open')
  const [query, setQuery] = useState('')
  const [problem, setProblem] = useState('')
  const rows = service.listTasks({ today: today(), show, query })
  const open = service.listTasks({ today: today(), show: 'open' }).length

  function add(title: string) {
    return attempt(() => change(() => service.addTask({ ...at(), title })))
  }

  function tick({ task }: Row) {
    const closed = task.status === 'done' || task.status === 'cancelled'
    const why = attempt(() => {
      change(() => {
        if (closed) service.reopenTask({ ...at(), taskId: task.id })
        else service.completeTask({ ...at(), taskId: task.id })
      })
    })
    setProblem(why)
  }

  let empty = nothing[show]
  if (query.trim() !== '') empty = 'No task here has those words.'
  return (
    <>
      <TabHeader title="Tasks" note={plural(open, 'open task', 'open tasks')} />
      <Page>
        <AddTask onAdd={add} />
        <View style={styles.find}>
          <Chips label="Show" bare options={shows} value={show} onChange={setShow} />
          <Field label="Search" placeholder="A word, or a code such as TSK-001" value={query} onChangeText={setQuery} maxLength={100} />
        </View>
        <View style={styles.list}>
          <Problem message={problem} />
          {rows.map((row) => (
            <TaskRow
              key={row.task.id}
              row={row}
              today={today()}
              onOpen={() => router.push(`/tasks/${row.task.id}`)}
              onTick={() => tick(row)}
            />
          ))}
          {rows.length === 0 && <Note>{empty}</Note>}
        </View>
      </Page>
    </>
  )
}

export default Tasks

const styles = StyleSheet.create({ find: { gap: space.md }, list: { gap: space.sm } })
