import { router, Stack, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { addDays } from '../../calendar.ts'
import { at, attempt, change, service, today, useWorkspace } from '../../client.ts'
import { ChangeList } from '../../components/ChangeList.tsx'
import { Checklist } from '../../components/Checklist.tsx'
import { FinishCard } from '../../components/FinishCard.tsx'
import { TimeList } from '../../components/TimeList.tsx'
import { Cover } from '../../components/internal/Cover.tsx'
import { DayPicker } from '../../components/internal/DayPicker.tsx'
import { Page } from '../../components/internal/Page.tsx'
import { Button, Chips, ConfirmButton, Field, Note, Problem, Section, Stepper } from '../../components/internal/parts.tsx'
import type { Requests, Results } from '../../contracts.ts'
import { readAddress } from '../../domains/projects.domain.ts'
import { quadrants } from '../../domains/tasks.domain.ts'
import { dayInWords, duration, spent } from '../../format.ts'
import type { Priority, Quadrant, Task } from '../../schema.ts'
import { colors, priorities, quadrantStyle, space } from '../../theme.ts'

type Shown = Results['viewTask']
type Fields = Omit<Requests['updateTask'], 'now' | 'today' | 'taskId'>

const NONE = 'none'

// Everything about one task.
export function TaskDetail() {
  useWorkspace()
  const { id } = useLocalSearchParams<{ id: string }>()
  const view = find(id)
  if (!view) return <Gone />
  return <Open key={id} view={view} />
}

export default TaskDetail

function find(taskId: string): Shown | undefined {
  try {
    return service.viewTask({ ...at(), taskId })
  } catch {
    return undefined
  }
}

function Open({ view }: { view: Shown }) {
  const [problem, setProblem] = useState('')
  const [finishing, setFinishing] = useState(false)
  const { task, project, worked, inToday } = view
  const taskId = task.id
  const deleted = task.deleted !== null
  const closed = deleted || task.status === 'done' || task.status === 'cancelled'

  function act(action: () => void) {
    setProblem(attempt(() => change(action)))
  }

  // Changes some of a task's own details and keeps the rest.
  function edit(changes: Partial<Fields>) {
    act(() => service.updateTask({ ...at(), taskId, ...fieldsOf(task), ...changes }))
  }

  function finish(actual?: number) {
    act(() => service.completeTask({ ...at(), taskId, actual }))
    setFinishing(false)
  }

  return (
    <Page>
      <Stack.Screen options={{ title: task.code }} />
      <View style={styles.top}>
        <View style={styles.named}>
          <Cover task={task} project={project} size={64} />
          <View style={styles.words}>
            <Text accessibilityRole="header" style={styles.title}>
              {task.title}
            </Text>
            <Note>{about(view)}</Note>
          </View>
        </View>
        {project && <Button label={'Open ' + project.title} onPress={() => router.push(`/projects/${project.id}`)} />}
      </View>
      <Problem message={problem} />
      {finishing && (
        <FinishCard title={task.title} counted={Math.round(worked / 60000)} onFinish={finish} onCancel={() => setFinishing(false)} />
      )}
      {deleted && (
        <View style={styles.row}>
          <Button label="Bring it back" kind="main" onPress={() => act(() => service.restoreTasks({ ...at(), taskIds: [taskId] }))} />
        </View>
      )}
      {!finishing && !deleted && (
        <View style={styles.row}>
          {!closed && <Button label="Finish" kind="main" onPress={() => setFinishing(true)} />}
          {!closed && !inToday && <Button label="Do it next" onPress={() => act(() => service.addToDay({ ...at(), taskId, place: 'next' }))} />}
          {closed && <Button label="Open it again" kind="main" onPress={() => act(() => service.reopenTask({ ...at(), taskId }))} />}
        </View>
      )}
      {!closed && <Planning task={task} act={act} />}
      {!deleted && (
        <>
          <Section title="Steps">
            <Checklist steps={task.todos} onChange={(todos) => edit({ todos })} />
          </Section>
          <Section title="Time spent">
            <Times task={task} />
          </Section>
          <Details key={detailsKey(task)} task={task} onSave={edit} />
        </>
      )}
      <Section title="What changed today">
        <ChangeList changes={service.listChanges({ taskId })} />
        <Button label="Undo something" onPress={() => router.push('/changes')} />
      </Section>
      {!closed && (
        <ConfirmButton
          label="Cancel this task"
          ask="Cancel it? It stays in your list under Cancelled."
          yes="Cancel the task"
          onConfirm={() => act(() => service.cancelTask({ ...at(), taskId }))}
        />
      )}
      {!deleted && <Button label="Delete this task" kind="danger" onPress={() => act(() => service.deleteTasks({ ...at(), taskIds: [taskId] }))} />}
      <Problem message={problem} />
    </Page>
  )
}

function fieldsOf({ title, notes, projectId, priority, estimate, dueDate, todos, picture }: Task): Fields {
  return { title, notes, projectId, priority, estimate, dueDate, todos, picture }
}

// The form starts again when what it edits has been saved, and not when a step is ticked.
function detailsKey(task: Task) {
  const { todos, ...rest } = fieldsOf(task)
  return JSON.stringify(rest)
}

// Each stretch on the clock. A finished task also has how long somebody said it took.
function Times({ task }: { task: Task }) {
  const taskId = task.id
  const list = {
    stretches: service.listTime({ ...at(), taskId }),
    today: today(),
    onCorrect: (intervalId: string, minutes: number | null) =>
      attempt(() => change(() => service.correctTime({ ...at(), intervalId, minutes }))),
  }
  if (task.status !== 'done') return <TimeList {...list} />
  return (
    <TimeList
      {...list}
      took={task.actual}
      onTook={(minutes) => attempt(() => change(() => service.reportTime({ ...at(), taskId, minutes })))}
    />
  )
}

function about({ task, worked, running, inToday }: Shown) {
  const list: string[] = []
  if (task.deleted !== null) return 'Deleted. Everything about it is kept.'
  if (task.status === 'done') list.push('Done')
  if (task.status === 'cancelled') list.push('Cancelled')
  if (running) list.push('The clock is running')
  if (inToday) list.push('In today')
  if (!inToday && task.scheduledDate) list.push('For ' + dayInWords(task.scheduledDate, today()))
  if (task.replied) list.push('A reply came')
  if (task.followUpOn) list.push('Waiting for a reply')
  if (worked > 0) list.push(spent(worked) + ' worked')
  if (task.actual) list.push('Took ' + duration(task.actual))
  if (list.length === 0) return 'Not planned yet'
  return list.join(' · ')
}

// When to do it, whether somebody else has it, and its box on the matrix. Each saves at once.
function Planning({ task, act }: { task: Task; act: (action: () => void) => void }) {
  const [choosing, setChoosing] = useState(false)
  const waiting = task.followUpOn !== null
  const taskId = task.id
  const boxes = quadrants.map((quadrant) => ({ value: quadrant as Quadrant | 'none', label: quadrantStyle[quadrant].label }))

  function sort(value: Quadrant | 'none') {
    let quadrant: Quadrant | null = null
    if (value !== NONE) quadrant = value
    act(() => service.sortTask({ ...at(), taskId, quadrant }))
  }

  function lookAgain(day: string | null) {
    if (day) act(() => service.waitForReply({ ...at(), taskId, day }))
    setChoosing(false)
  }

  return (
    <>
      <Section title="Plan">
        <DayPicker
          label="Do it"
          none="No day"
          today={today()}
          value={task.scheduledDate}
          onChange={(day) => act(() => service.scheduleTask({ ...at(), taskId, day }))}
        />
        <Chips label="On the matrix" options={[{ value: NONE, label: 'Not sorted' }, ...boxes]} value={task.quadrant ?? NONE} onChange={sort} />
      </Section>
      <Section title="Waiting for somebody" note={waitingNote(task)}>
        <View style={styles.row}>
          {waiting && <Button label="The reply came" kind="main" onPress={() => act(() => service.replyReceived({ ...at(), taskId }))} />}
          <Button label="Follow up in one week" onPress={() => lookAgain(addDays(today(), 7))} />
          <Button label="Follow up in two weeks" onPress={() => lookAgain(addDays(today(), 14))} />
          <Button label="Another day" expanded={choosing} onPress={() => setChoosing(!choosing)} />
          {waiting && (
            <Button label="Not waiting" kind="quiet" onPress={() => act(() => service.scheduleTask({ ...at(), taskId, day: null }))} />
          )}
        </View>
        {choosing && <DayPicker label="Look again" later today={today()} value={task.followUpOn} onChange={lookAgain} />}
      </Section>
    </>
  )
}

function waitingNote({ followUpOn }: Task) {
  if (!followUpOn) return 'Put it aside until somebody answers. It comes back in the review on the day you choose.'
  return 'You’ll look again ' + dayInWords(followUpOn, today()) + '. Choose again to start the wait over.'
}

// The details you write. They save together.
function Details({ task, onSave }: { task: Task; onSave: (changes: Partial<Fields>) => void }) {
  const [title, setTitle] = useState(task.title)
  const [notes, setNotes] = useState(task.notes)
  const [projectId, setProjectId] = useState(task.projectId ?? NONE)
  const [priority, setPriority] = useState<Priority | 'none'>(task.priority ?? NONE)
  const [estimate, setEstimate] = useState(task.estimate ?? 0)
  const [dueDate, setDueDate] = useState(task.dueDate)
  const [picture, setPicture] = useState(task.picture ?? '')

  const projects = service.listProjects({ today: today() }).map((row) => row.project)
  const projectChoices = projects.map((project) => ({ value: project.id, label: project.title }))
  const draft = {
    title,
    notes,
    projectId: orNull(projectId),
    priority: orNull(priority) as Priority | null,
    estimate: estimate || null,
    dueDate,
    picture: readPicture(picture),
  }
  const saved = { title: task.title, notes: task.notes, projectId: task.projectId, priority: task.priority, estimate: task.estimate, dueDate: task.dueDate, picture: task.picture }
  const same = JSON.stringify(draft) === JSON.stringify(saved)
  const wrongPicture = picture.trim() !== '' && draft.picture === null
  let estimateText = 'None'
  if (estimate > 0) estimateText = duration(estimate)

  return (
    <Section title="Details">
      <Field label="Title" value={title} onChangeText={setTitle} maxLength={200} />
      <Field label="Notes" value={notes} onChangeText={setNotes} maxLength={2000} multiline />
      <Chips label="Project" options={[{ value: NONE, label: 'None' }, ...projectChoices]} value={projectId} onChange={setProjectId} />
      <Chips label="Priority" options={[{ value: NONE, label: 'None' }, ...priorities]} value={priority} onChange={setPriority} />
      <Stepper label="Estimate" value={estimate} text={estimateText} step={5} min={0} max={480} onChange={setEstimate} />
      <DayPicker label="Due" none="No date" today={today()} value={dueDate} onChange={setDueDate} />
      <Field
        label="Picture"
        hint="The web address of a picture, starting with https. Leave it empty to use one from a link in the notes, or the project’s."
        value={picture}
        onChangeText={setPicture}
        maxLength={2048}
        autoCapitalize="none"
        autoCorrect={false}
        inputMode="url"
      />
      {wrongPicture && <Problem message="Type the address of a picture, such as https://example.com/shed.jpg." />}
      <Button label="Save details" kind="main" disabled={wrongPicture || same || title.trim() === ''} onPress={() => onSave(draft)} />
    </Section>
  )
}

// A picture's address, or null when it isn't one that is safe to load.
function readPicture(text: string) {
  const address = readAddress(text)
  if (address?.startsWith('https:')) return address
  return null
}

function orNull(value: string) {
  if (value === NONE) return null
  return value
}

function Gone() {
  return (
    <Page>
      <Section title="That task isn’t here" note="It may have been undone.">
        <Button label="Your tasks" kind="main" onPress={() => router.replace('/tasks')} />
      </Section>
    </Page>
  )
}

const styles = StyleSheet.create({
  top: { gap: space.md, alignItems: 'flex-start' },
  named: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  words: { flex: 1, gap: space.xs },
  title: { fontSize: 24, lineHeight: 30, fontWeight: '700', letterSpacing: -0.4, color: colors.ink },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
})
