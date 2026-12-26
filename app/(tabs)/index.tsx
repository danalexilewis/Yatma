import { router } from 'expo-router'
import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { at, attempt, change, service, today, useClock, useWorkspace } from '../../client.ts'
import { AddToStack, type Kind } from '../../components/AddToStack.tsx'
import { FinishCard } from '../../components/FinishCard.tsx'
import { StackMenu } from '../../components/StackMenu.tsx'
import { StackRow } from '../../components/StackRow.tsx'
import { FocusIcon } from '../../components/internal/Icons.tsx'
import { Page, TabHeader } from '../../components/internal/Page.tsx'
import { Button, Note, Problem, Section } from '../../components/internal/parts.tsx'
import type { Results } from '../../contracts.ts'
import { clockTime, longDay, spent } from '../../format.ts'
import { colors, digits, space } from '../../theme.ts'

type Placed = Results['viewDay']['stack'][number]

// Today, the first tab: one stack to work down.
export function Today() {
  useWorkspace()
  useClock(1000)
  const [openId, setOpenId] = useState('')
  const [finishingId, setFinishingId] = useState('')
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
    setFinishingId('')
    if (entryId === openId) setOpenId('')
    else setOpenId(entryId)
  }

  // A task asks how long it took first. Anything else is simply done.
  function finish({ entry }: Placed) {
    setOpenId('')
    if (entry.kind === 'task') setFinishingId(entry.id)
    else act(() => service.finishEntry({ ...at(), entryId: entry.id }))
  }

  function finishTask(entryId: string, actual?: number) {
    act(() => service.finishEntry({ ...at(), entryId, actual }))
    setFinishingId('')
  }

  function add({ kind, title, minutes }: { kind: Kind; title: string; minutes: number }) {
    return attempt(() => {
      change(() => {
        if (kind === 'task') service.addTask({ ...at(), title, estimate: minutes, scheduledDate: today() })
        else service.addEntry({ ...at(), kind, title, minutes })
      })
    })
  }

  function menu(item: Placed, place: number) {
    const entryId = item.entry.id
    return (
      <StackMenu
        item={item}
        today={today()}
        first={place === 0}
        last={place === stack.length - 1}
        problem={problem}
        onPlay={() => act(() => service.playEntry({ ...at(), entryId }))}
        onPause={() => act(() => service.pauseEntry(at()))}
        onMove={(to) => act(() => service.moveEntry({ ...at(), entryId, to }))}
        onResize={(minutes) => act(() => service.resizeEntry({ ...at(), entryId, minutes }))}
        onLater={(minutes) => act(() => service.laterEntry({ ...at(), entryId, minutes }))}
        onDefer={(day) => act(() => service.deferEntry({ ...at(), entryId, day }))}
        onRemove={() => act(() => service.removeEntry({ ...at(), entryId }))}
        onOpen={() => router.push(`/tasks/${item.entry.taskId}`)}
      />
    )
  }

  function row(item: Placed, place: number) {
    const { entry, worked } = item
    if (entry.id === finishingId) {
      return (
        <FinishCard
          key={entry.id}
          title={entry.title}
          counted={Math.round(worked / 60000)}
          onFinish={(actual) => finishTask(entry.id, actual)}
          onCancel={() => setFinishingId('')}
        />
      )
    }
    return (
      <StackRow key={entry.id} item={item} open={entry.id === openId} onToggle={() => toggle(entry.id)} onFinish={() => finish(item)}>
        {menu(item, place)}
      </StackRow>
    )
  }

  return (
    <>
      <TabHeader title="Today" note={longDay(today())} />
      <Page>
        <View style={styles.row}>
          <Button
            label={focusLabel(view.running)}
            kind="main"
            icon={<FocusIcon size={20} color={colors.onPine} />}
            onPress={() => router.push('/focus')}
          />
          <Button label={reviewLabel(view.day.reviewed)} onPress={() => router.push('/review')} />
          <Button label="Break now" onPress={() => act(() => service.takeBreak(at()))} />
        </View>
        <Section title={'Your stack · ' + stack.length} note={endNote(stack)}>
          {openId === '' && <Problem message={problem} />}
          <View style={styles.list}>{stack.map(row)}</View>
        </Section>
        <Section title="Add something">
          <AddToStack usual={service.readPreferences({}).defaultMinutes} onAdd={add} />
          <Routines onLoad={(routineId) => act(() => service.loadRoutine({ ...at(), routineId }))} />
        </Section>
        {finished.length > 0 && (
          <Section title={'Finished · ' + finished.length}>
            <View>
              {finished.map(({ entry, worked }) => (
                <View key={entry.id} style={styles.done}>
                  <Text style={styles.doneTitle}>{entry.title}</Text>
                  {worked > 0 && <Text style={[styles.doneTime, digits]}>{spent(worked)}</Text>}
                </View>
              ))}
            </View>
          </Section>
        )}
      </Page>
    </>
  )
}

export default Today

function Routines({ onLoad }: { onLoad: (routineId: string) => void }) {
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
  if (stack.length === 0) return 'Your stack is clear. Add something below, or see what the review suggests.'
  return 'Straight through, you’d finish at ' + clockTime(stack[stack.length - 1].ends) + '.'
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  list: { gap: space.sm },
  done: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 36 },
  doneTitle: { flex: 1, fontSize: 15, lineHeight: 20, textDecorationLine: 'line-through', color: colors.muted },
  doneTime: { fontSize: 14, color: colors.muted },
})
