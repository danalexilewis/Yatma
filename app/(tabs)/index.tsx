import { router } from 'expo-router'
import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { addDays } from '../../calendar.ts'
import { at, attempt, change, service, today, useClock, useWorkspace } from '../../client.ts'
import { AddToStack, type Kind } from '../../components/AddToStack.tsx'
import { BrainDump, type Dumped } from '../../components/BrainDump.tsx'
import { FinishedNote } from '../../components/FinishedNote.tsx'
import { StackMenu } from '../../components/StackMenu.tsx'
import { StackRow } from '../../components/StackRow.tsx'
import { TimeList } from '../../components/TimeList.tsx'
import { DragList, DragPage, type Drop } from '../../components/internal/Drag.tsx'
import { FocusIcon, PlusSignIcon } from '../../components/internal/Icons.tsx'
import { TabHeader } from '../../components/internal/Page.tsx'
import { Button, Chips, Note, Problem, Section } from '../../components/internal/parts.tsx'
import type { SwipeAction } from '../../components/internal/SwipeRow.tsx'
import type { Results } from '../../contracts.ts'
import { clockTime, counted, longDay, momentOf, plural, spent } from '../../format.ts'
import { useColors, useStyles } from '../../components/internal/look.tsx'
import { digits, space, type Colors } from '../../theme.ts'

type Placed = Results['viewDay']['stack'][number]

type Adding = 'closed' | 'one' | 'many'
const ways: { value: Adding; label: string }[] = [
  { value: 'one', label: 'One thing' },
  { value: 'many', label: 'Several at once' },
]

// Where a dragged item can go besides another place in the stack.
const targets = [
  { id: 'later', label: 'Do it last' },
  { id: 'tomorrow', label: 'Tomorrow' },
  { id: 'off', label: 'Off today' },
]

// Today, the first tab: one stack to work down.
export function Today() {
  const colors = useColors()
  const styles = useStyles(makeStyles)
  useWorkspace()
  useClock(1000)
  const [openId, setOpenId] = useState('')
  // The task finished last, until the note about it is closed.
  const [doneId, setDoneId] = useState('')
  const [adding, setAdding] = useState<Adding>('closed')
  const [moved, setMoved] = useState(0)
  const [swipedId, setSwipedId] = useState('')
  const [timesId, setTimesId] = useState('')
  const [problem, setProblem] = useState('')
  const view = service.viewDay(at())
  const { stack, finished } = view

  // Does something that may be refused, and keeps the reason to show.
  function act(action: () => void) {
    const why = attempt(() => change(action))
    setProblem(why)
    return why === ''
  }

  function toggle(entryId: string) {
    setProblem('')
    setSwipedId('')
    if (entryId === openId) setOpenId('')
    else setOpenId(entryId)
  }

  // Finished at a press, with the clock's time. The note that follows can change it.
  function finish({ entry, worked }: Placed) {
    setOpenId('')
    const actual = entry.taskId ? counted(worked) : undefined
    const done = act(() => service.finishEntry({ ...at(), entryId: entry.id, actual }))
    if (done && entry.taskId) setDoneId(entry.taskId)
  }

  function add({ kind, title, minutes, time }: { kind: Kind; title: string; minutes: number; time: number | null }) {
    let pinnedAt: number | null = null
    if (time !== null) pinnedAt = momentOf(today(), time)
    return attempt(() => {
      change(() => {
        if (kind !== 'task') service.addEntry({ ...at(), kind, title, minutes, pinnedAt })
        else service.addMany({ ...at(), items: [{ title, estimate: minutes, scheduledDate: today(), pinnedAt }] })
      })
    })
  }

  function addSeveral(items: Dumped[]) {
    const why = attempt(() => change(() => service.addMany({ ...at(), items })))
    if (why === '') setAdding('closed')
    return why
  }

  function moveRest() {
    let count = 0
    const done = act(() => {
      count = service.deferRest(at()).length
    })
    if (done) setMoved(count)
  }

  function showAdding() {
    setMoved(0)
    if (adding === 'closed') setAdding('one')
    else setAdding('closed')
  }

  function later({ entry, left }: Placed) {
    // One that has run out needs more time before it can wait at the bottom.
    if (left === 0) act(() => service.laterEntry({ ...at(), entryId: entry.id, minutes: 10 }))
    else act(() => service.laterEntry({ ...at(), entryId: entry.id }))
  }

  function drop(to: Drop) {
    const item = stack.find((one) => one.entry.id === to.id)
    if (!item) return
    const entryId = item.entry.id
    setOpenId('')
    if (!('target' in to)) act(() => service.placeEntry({ ...at(), entryId, before: unpinnedFrom(to.before) }))
    else if (to.target === 'later') later(item)
    else if (to.target === 'off') act(() => service.removeEntry({ ...at(), entryId }))
    else act(() => service.deferEntry({ ...at(), entryId, day: addDays(today(), 1) }))
  }

  // A pinned item is placed by its time, so dropping before one means before whatever follows it.
  function unpinnedFrom(before: string | null) {
    const place = stack.findIndex((item) => item.entry.id === before)
    if (place < 0) return before
    return stack.slice(place).find((item) => item.entry.pinnedAt === null)?.entry.id ?? null
  }

  function swipes(item: Placed) {
    const entryId = item.entry.id
    const right: SwipeAction[] = []
    if (item.running) {
      right.push({ label: 'Pause', onPress: () => act(() => service.pauseEntry(at())) })
      right.push({ label: 'Finish', onPress: () => finish(item) })
    } else right.push({ label: 'Start', onPress: () => act(() => service.playEntry({ ...at(), entryId })) })
    const left: SwipeAction[] = []
    if (item.entry.pinnedAt === null) left.push({ label: 'Do it last', onPress: () => later(item) })
    if (item.entry.kind === 'task' && !item.running) {
      const day = addDays(today(), 1)
      left.push({ label: 'Tomorrow', onPress: () => act(() => service.deferEntry({ ...at(), entryId, day })) })
    }
    return { right, left }
  }

  function menu(item: Placed) {
    const entryId = item.entry.id
    // Its place among those that follow your order.
    const flexible = stack.filter((other) => other.entry.pinnedAt === null)
    const place = flexible.indexOf(item)
    return (
      <StackMenu
        item={item}
        today={today()}
        first={place === 0}
        last={place === flexible.length - 1}
        problem={problem}
        onPlay={() => act(() => service.playEntry({ ...at(), entryId }))}
        onPause={() => act(() => service.pauseEntry(at()))}
        onMove={(to) => act(() => service.moveEntry({ ...at(), entryId, to }))}
        onResize={(minutes) => act(() => service.resizeEntry({ ...at(), entryId, minutes }))}
        onLater={() => later(item)}
        onDefer={(day) => act(() => service.deferEntry({ ...at(), entryId, day }))}
        onRemove={() => act(() => service.removeEntry({ ...at(), entryId }))}
        onPin={(minutes) => {
          let pinnedAt: number | null = null
          if (minutes !== null) pinnedAt = momentOf(today(), minutes)
          act(() => service.pinEntry({ ...at(), entryId, pinnedAt }))
        }}
        onOpen={() => router.push(`/tasks/${item.entry.taskId}`)}
      />
    )
  }

  function row(item: Placed) {
    const { entry } = item
    return (
      <StackRow
        key={entry.id}
        item={item}
        open={entry.id === openId}
        onToggle={() => toggle(entry.id)}
        onFinish={() => finish(item)}
        onStep={(to) => act(() => service.moveEntry({ ...at(), entryId: entry.id, to }))}
        {...swipes(item)}
        swiped={entry.id === swipedId}
        onSwipe={(swiped) => setSwipedId(openAfter(entry.id, swiped))}
      >
        {menu(item)}
      </StackRow>
    )
  }

  return (
    <>
      <TabHeader title="Today" note={longDay(today())} />
      <DragPage targets={targets} onDrop={drop}>
        <View style={styles.row}>
          <Button
            label={focusLabel(view.running)}
            kind="main"
            icon={<FocusIcon size={20} color={colors.onAccent} />}
            onPress={() => router.push('/focus')}
          />
          <Button label={reviewLabel(view.day.reviewed)} onPress={() => router.push('/review')} />
          <Button label="Break now" onPress={() => act(() => service.takeBreak(at()))} />
          <Button label="Add" expanded={adding !== 'closed'} icon={<PlusSignIcon size={20} />} onPress={showAdding} />
        </View>
        {adding !== 'closed' && (
          <View style={styles.adding}>
            <Chips label="How to add" bare options={ways} value={adding} onChange={setAdding} />
            {adding === 'one' && (
              <>
                <AddToStack usual={service.readPreferences({}).defaultMinutes} onAdd={add} />
                <Routines onLoad={(routineId) => act(() => service.loadRoutine({ ...at(), routineId }))} />
              </>
            )}
            {adding === 'many' && <BrainDump today={today()} usualDay={today()} onAdd={addSeveral} />}
          </View>
        )}
        {doneId !== '' && <Done key={doneId} taskId={doneId} onClose={() => setDoneId('')} />}
        {/* Gone once a task is back, as after Undo. */}
        {moved > 0 && !stack.some((item) => item.entry.kind === 'task') && <Note>{'Moved ' + plural(moved, 'task', 'tasks') + ' to tomorrow. Undo, at the top, brings them back.'}</Note>}
        <Section title={'Your stack · ' + stack.length} note={endNote(stack)}>
          {openId === '' && <Problem message={problem} />}
          <DragList id="stack">{stack.map(row)}</DragList>
        </Section>
        {stack.some((item) => item.entry.kind === 'task') && (
          <View style={styles.row}>
            <Button label="Move the rest to tomorrow" onPress={moveRest} />
          </View>
        )}
        {finished.length > 0 && (
          <Section title={'Finished · ' + finished.length} note="Choose one to see or correct its time.">
            <View>
              {finished.map(({ entry, worked }) => (
                <View key={entry.id}>
                  <Pressable
                    onPress={() => setTimesId(openAfter(entry.id, entry.id !== timesId))}
                    accessibilityRole="button"
                    aria-expanded={entry.id === timesId}
                    style={({ pressed }) => [styles.done, pressed && styles.pressed]}
                  >
                    <Text style={styles.doneTitle}>{entry.title}</Text>
                    {worked > 0 && <Text style={[styles.doneTime, digits]}>{spent(worked)}</Text>}
                  </Pressable>
                  {entry.id === timesId && <Times entryId={entry.id} taskId={entry.taskId} />}
                </View>
              ))}
            </View>
          </Section>
        )}
      </DragPage>
    </>
  )
}

export default Today

// The note about the task just finished.
function Done({ taskId, onClose }: { taskId: string; onClose: () => void }) {
  const { task } = service.viewTask({ ...at(), taskId })
  // Undo may have opened it again.
  if (task.status !== 'done') return null
  return (
    <FinishedNote
      title={task.title}
      took={task.actual}
      onTook={(minutes) => attempt(() => change(() => service.reportTime({ ...at(), taskId, minutes })))}
      onClose={onClose}
    />
  )
}

// The time spent on something finished. A task also has how long somebody said it took.
function Times({ entryId, taskId }: { entryId: string; taskId: string | null }) {
  const correct = (intervalId: string, minutes: number | null) =>
    attempt(() => change(() => service.correctTime({ ...at(), intervalId, minutes })))
  const stretches = service.listTime({ ...at(), entryId })
  if (!taskId) return <TimeList stretches={stretches} today={today()} onCorrect={correct} />
  const { task } = service.viewTask({ ...at(), taskId })
  return (
    <TimeList
      stretches={stretches}
      today={today()}
      onCorrect={correct}
      took={task.actual}
      onTook={(minutes) => attempt(() => change(() => service.reportTime({ ...at(), taskId, minutes })))}
    />
  )
}

// Which one is open, after one of them opens or closes.
function openAfter(id: string, isOpen: boolean) {
  if (isOpen) return id
  return ''
}

function Routines({ onLoad }: { onLoad: (routineId: string) => void }) {
  const styles = useStyles(makeStyles)
  const routines = service.listRoutines({})
  if (routines.length === 0) return null
  return (
    <>
      <Note>Or add a whole routine:</Note>
      <View style={styles.row}>
        {routines.map((routine) => (
          <Button key={routine.id} label={routine.title} onPress={() => onLoad(routine.id)} />
        ))}
      </View>
    </>
  )
}

function focusLabel(running: string | null) {
  if (running) return 'Back to Focus'
  return 'Open Focus'
}

function reviewLabel(reviewed: boolean) {
  if (reviewed) return 'Review again'
  return 'Review the day'
}

function endNote(stack: Placed[]) {
  if (stack.length === 0) return 'Your stack is clear. Add something above, or see what the review suggests.'
  return 'Straight through, you’d finish at ' + clockTime(Math.max(...stack.map((item) => item.ends))) + '.'
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  adding: { gap: space.md },
  done: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 44 },
  pressed: { opacity: 0.6 },
  doneTitle: { flex: 1, fontSize: 15, lineHeight: 20, textDecorationLine: 'line-through', color: colors.muted },
  doneTime: { fontSize: 14, color: colors.muted },
})
