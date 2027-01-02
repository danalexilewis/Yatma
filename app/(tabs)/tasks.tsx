import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { addDays, weekday } from '../../calendar.ts'
import { at, attempt, change, service, today, useWorkspace } from '../../client.ts'
import { AddTask } from '../../components/AddTask.tsx'
import { BrainDump, type Dumped } from '../../components/BrainDump.tsx'
import { BulkBar, type BulkChange } from '../../components/BulkBar.tsx'
import { noFilters, TaskFilters, type Filters } from '../../components/TaskFilters.tsx'
import { TaskRow } from '../../components/TaskRow.tsx'
import { Page, TabHeader } from '../../components/internal/Page.tsx'
import { Button, Chips, Field, Note, Problem } from '../../components/internal/parts.tsx'
import type { SwipeAction } from '../../components/internal/SwipeRow.tsx'
import type { Requests, Results } from '../../contracts.ts'
import { isOpen } from '../../domains/tasks.domain.ts'
import { plural } from '../../format.ts'
import { space } from '../../theme.ts'

type Ask = Requests['listTasks']
type Show = Ask['show']
type Row = Results['listTasks'][number]

const shows: { value: Show; label: string }[] = [
  { value: 'open', label: 'Open' },
  { value: 'waiting', label: 'Waiting' },
  { value: 'done', label: 'Done' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'all', label: 'All' },
  { value: 'deleted', label: 'Deleted' },
]
const nothing: Record<Show, string> = {
  open: 'Nothing left to do. Add a task above.',
  waiting: 'You aren’t waiting on anybody.',
  done: 'Finished tasks show here.',
  cancelled: 'Cancelled tasks show here, with why.',
  all: 'No tasks yet. Add one above.',
  deleted: 'Deleted tasks show here, and you can bring them back.',
}

// Tasks, the second tab: everything there is to do. With ?new= in the address, it is ready for a
// new one.
export function Tasks() {
  useWorkspace()
  const { new: wanted } = useLocalSearchParams<{ new?: string }>()
  const [show, setShow] = useState<Show>('open')
  const [filters, setFilters] = useState<Filters>(noFilters)
  const [query, setQuery] = useState('')
  const [problem, setProblem] = useState('')
  const [swipedId, setSwipedId] = useState('')
  const [selecting, setSelecting] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  const [dumping, setDumping] = useState(false)
  const rows = service.listTasks({ today: today(), show, query, ...askFor(filters) })
  const open = service.listTasks({ today: today(), show: 'open' }).length
  // Only what you can see is changed, even if a filter has hidden something chosen before.
  const chosen = picked.filter((id) => rows.some((row) => row.task.id === id))

  // Once the cursor is in the field, the address goes back to normal, so it can be asked again.
  useEffect(() => {
    if (wanted) router.setParams({ new: undefined })
  }, [wanted])

  // Does something that may be refused, and keeps the reason to show.
  function act(action: () => void) {
    const why = attempt(() => change(action))
    setProblem(why)
    return why === ''
  }

  function add(title: string) {
    return attempt(() => change(() => service.addTask({ ...at(), title })))
  }

  function addSeveral(items: Dumped[]) {
    const why = attempt(() => change(() => service.addMany({ ...at(), items })))
    if (why === '') setDumping(false)
    return why
  }

  function tick({ task }: Row) {
    const closed = task.status === 'done' || task.status === 'cancelled'
    if (closed) act(() => service.reopenTask({ ...at(), taskId: task.id }))
    else act(() => service.completeTask({ ...at(), taskId: task.id }))
  }

  function showOnly(next: Show) {
    setShow(next)
    setPicked([])
    setSwipedId('')
    setProblem('')
  }

  function toggleSelecting() {
    setSelecting(!selecting)
    setPicked([])
    setSwipedId('')
    setProblem('')
  }

  function choose(taskId: string) {
    if (chosen.includes(taskId)) setPicked(chosen.filter((id) => id !== taskId))
    else setPicked([...chosen, taskId])
  }

  // Does something to all of the chosen tasks, then starts choosing afresh.
  function actOnChosen(action: () => void) {
    if (act(action)) setPicked([])
  }

  function changeChosen(fields: BulkChange) {
    actOnChosen(() => service.changeTasks({ ...at(), taskIds: chosen, ...fields }))
  }

  function swipes({ task, inToday }: Row): { right: SwipeAction[]; left: SwipeAction[] } {
    const give = (day: string | null) => () => act(() => service.scheduleTask({ ...at(), taskId: task.id, day }))
    if (!isOpen(task)) return { right: [], left: [] }
    let first: SwipeAction = { label: 'Today', onPress: give(today()) }
    if (inToday) first = { label: 'Off today', onPress: give(null) }
    return {
      right: [first],
      left: [
        { label: 'Tomorrow', onPress: give(addDays(today(), 1)) },
        { label: 'Next week', onPress: give(addDays(today(), 7 - weekday(today()))) },
      ],
    }
  }

  function row(item: Row) {
    const { task } = item
    let onChoose: (() => void) | undefined
    if (selecting) onChoose = () => choose(task.id)
    return (
      <TaskRow
        key={task.id}
        row={item}
        today={today()}
        onOpen={() => router.push(`/tasks/${task.id}`)}
        onTick={() => tick(item)}
        chosen={chosen.includes(task.id)}
        onChoose={onChoose}
        {...swipes(item)}
        swiped={task.id === swipedId}
        onSwipe={(swiped) => {
          if (swiped) setSwipedId(task.id)
          else setSwipedId('')
        }}
      />
    )
  }

  const projects = service.listProjects({ today: today() }).map((item) => item.project)
  const archived = service.listProjects({ today: today(), archived: true }).map((item) => item.project)
  const footer = selecting && (
    <BulkBar
      count={chosen.length}
      all={chosen.length === rows.length}
      projects={projects}
      today={today()}
      deleted={show === 'deleted'}
      problem={problem}
      onAll={() => setPicked(rows.map((item) => item.task.id))}
      onNone={() => setPicked([])}
      onChange={changeChosen}
      onDelete={() => actOnChosen(() => service.deleteTasks({ ...at(), taskIds: chosen }))}
      onRestore={() => actOnChosen(() => service.restoreTasks({ ...at(), taskIds: chosen }))}
    />
  )
  const isFiltered = filters.scheduled !== 'any' || filters.due !== 'any' || filters.project !== 'any'
  let empty = nothing[show]
  if (isFiltered) empty = 'No task here matches your filters.'
  if (query.trim() !== '') empty = 'No task here has those words.'
  return (
    <>
      <TabHeader title="Tasks" note={plural(open, 'open task', 'open tasks')} />
      <Page footer={footer}>
        <View style={styles.list}>
          <AddTask onAdd={add} wanted={wanted !== undefined} />
          <View style={styles.start}>
            <Button label="Add several at once" kind="quiet" expanded={dumping} onPress={() => setDumping(!dumping)} />
          </View>
          {dumping && <BrainDump today={today()} usualDay={null} onAdd={addSeveral} />}
        </View>
        <View style={styles.find}>
          <Chips label="Show" bare options={shows} value={show} onChange={showOnly} />
          <Field label="Search" placeholder="A word, or a code such as TSK-001" value={query} onChangeText={setQuery} maxLength={100} />
          <TaskFilters
            filters={filters}
            projects={[...projects, ...archived]}
            onChange={setFilters}
            selecting={selecting}
            onSelecting={toggleSelecting}
          />
        </View>
        <View style={styles.list}>
          {!selecting && <Problem message={problem} />}
          {rows.map(row)}
          {rows.length === 0 && <Note>{empty}</Note>}
        </View>
      </Page>
    </>
  )
}

export default Tasks

// The filters as a request. Whatever isn't in use is left out.
function askFor({ scheduled, due, sort, project }: Filters) {
  const ask: Partial<Ask> = {}
  if (scheduled !== 'any') ask.scheduled = scheduled
  if (due !== 'any') ask.due = due
  if (sort !== 'yours') ask.sort = sort
  if (project === 'none') ask.projectId = null
  if (project !== 'any' && project !== 'none') ask.projectId = project
  return ask
}

const styles = StyleSheet.create({ find: { gap: space.md }, list: { gap: space.sm }, start: { alignItems: 'flex-start' } })
