import { router } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { addDays, weekday } from '../calendar.ts'
import { at, attempt, change, service, today, useWorkspace } from '../client.ts'
import { LoadMeter } from '../components/LoadMeter.tsx'
import { MoveMenu } from '../components/MoveMenu.tsx'
import { PlannedCard } from '../components/PlannedCard.tsx'
import { SuggestionCard } from '../components/SuggestionCard.tsx'
import { DayPicker } from '../components/internal/DayPicker.tsx'
import { DragList, DragPage, type Drop } from '../components/internal/Drag.tsx'
import { Button, Note, Problem, Section } from '../components/internal/parts.tsx'
import type { Results } from '../contracts.ts'

type Placed = Results['viewDay']['stack'][number]
type Suggestion = Results['listSuggestions'][number]
type Way = 'up' | 'down'

const targets = [
  { id: 'tomorrow', label: 'Tomorrow' },
  { id: 'later', label: 'Later…' },
]

// Makes today fit the time there is: take tasks off, resize them, or bring one in. Drag between
// the two lists, or use the buttons.
export function Review() {
  useWorkspace()
  const [problem, setProblem] = useState('')
  // A planned item is known by its entry, and a suggestion by its task.
  const [openId, setOpenId] = useState('')
  const [swipedId, setSwipedId] = useState('')
  // A task that was dropped on Later, waiting for its day.
  const [waitingId, setWaitingId] = useState('')
  const { stack, load } = service.viewDay(at())
  const tasks = stack.filter((item) => item.entry.kind === 'task')
  const suggestions = service.listSuggestions({ today: today() })
  const tomorrow = addDays(today(), 1)
  const nextWeek = addDays(today(), 7 - weekday(today()))

  function act(action: () => void) {
    setProblem(attempt(() => change(action)))
  }

  function finish() {
    change(() => service.finishReview(at()))
    router.replace('/')
  }

  function toggle(id: string) {
    setSwipedId('')
    if (id === openId) setOpenId('')
    else setOpenId(id)
  }

  function swipe(id: string, swiped: boolean) {
    if (swiped) setSwipedId(id)
    else setSwipedId('')
  }

  function addToday(taskId: string, before?: string) {
    act(() => service.addToDay({ ...at(), taskId, place: 'end', before }))
  }

  function suggest(taskId: string, before: string | null) {
    act(() => service.suggestTask({ ...at(), taskId, before }))
  }

  // Tomorrow keeps the time a planned task has left. That is why it isn't only given a day.
  function toDay(id: string, day: string) {
    const planned = tasks.find((item) => item.entry.id === id)
    if (planned) act(() => service.deferEntry({ ...at(), entryId: id, day }))
    else act(() => service.scheduleTask({ ...at(), taskId: id, day }))
  }

  function drop(to: Drop) {
    setOpenId('')
    setWaitingId('')
    if ('target' in to) {
      if (to.target === 'later') setWaitingId(to.id)
      else toDay(to.id, tomorrow)
      return
    }
    const planned = tasks.find((item) => item.entry.id === to.id)
    const { before } = to
    if (planned && to.list === 'today') act(() => service.placeEntry({ ...at(), entryId: to.id, before }))
    if (planned && to.list === 'suggested') suggest(planned.entry.taskId!, before)
    if (!planned && to.list === 'today') addToday(to.id, before ?? undefined)
    if (!planned && to.list === 'suggested') suggest(to.id, before)
  }

  // One place up is before the row above. One place down is before the row after next.
  function neighbour(ids: string[], id: string, way: Way) {
    const place = ids.indexOf(id)
    if (way === 'up') return ids[place - 1] ?? id
    if (place === ids.length - 1) return id
    return ids[place + 2] ?? null
  }

  function stepPlanned(id: string, way: Way) {
    const ids = tasks.filter((item) => item.entry.pinnedAt === null).map((item) => item.entry.id)
    if (!ids.includes(id)) return
    const before = neighbour(ids, id, way)
    if (before !== id) act(() => service.placeEntry({ ...at(), entryId: id, before }))
  }

  function stepSuggestion(id: string, way: Way) {
    const before = neighbour(suggestions.map((item) => item.task.id), id, way)
    if (before !== id) suggest(id, before)
  }

  function planned(item: Placed, place: number) {
    const { entry, running } = item
    const id = entry.id
    const taskId = entry.taskId!
    return (
      <PlannedCard
        key={id}
        item={item}
        onResize={(minutes) => act(() => service.resizeEntry({ ...at(), entryId: id, minutes }))}
        onRemove={() => act(() => service.removeEntry({ ...at(), entryId: id }))}
        open={id === openId}
        onToggle={() => toggle(id)}
        onStep={(way) => stepPlanned(id, way)}
        right={[
          { label: 'Move up', onPress: () => stepPlanned(id, 'up') },
          { label: 'Move down', onPress: () => stepPlanned(id, 'down') },
        ]}
        left={[{ label: 'Not today', onPress: () => suggest(taskId, null) }]}
        swiped={id === swipedId}
        onSwipe={(swiped) => swipe(id, swiped)}
      >
        <MoveMenu
          today={today()}
          first={place === 0}
          last={place === tasks.length - 1}
          across="Back to the suggestions"
          busy={running}
          onStep={(way) => stepPlanned(id, way)}
          onAcross={() => suggest(taskId, null)}
          onDay={(day) => toDay(id, day)}
          onOpen={() => router.push(`/tasks/${taskId}`)}
        />
      </PlannedCard>
    )
  }

  function suggested(suggestion: Suggestion, place: number) {
    const taskId = suggestion.task.id
    return (
      <SuggestionCard
        key={taskId}
        suggestion={suggestion}
        onAdd={() => addToday(taskId)}
        onOpen={() => router.push(`/tasks/${taskId}`)}
        open={taskId === openId}
        onToggle={() => toggle(taskId)}
        onStep={(way) => stepSuggestion(taskId, way)}
        right={[
          { label: 'Done', onPress: () => act(() => service.completeTask({ ...at(), taskId })) },
          { label: 'Cancel', danger: true, onPress: () => act(() => service.cancelTask({ ...at(), taskId })) },
        ]}
        left={[
          { label: 'Tomorrow', onPress: () => toDay(taskId, tomorrow) },
          { label: 'Next week', onPress: () => toDay(taskId, nextWeek) },
        ]}
        swiped={taskId === swipedId}
        onSwipe={(swiped) => swipe(taskId, swiped)}
      >
        <MoveMenu
          today={today()}
          first={place === 0}
          last={place === suggestions.length - 1}
          across="Add to today"
          busy={false}
          onStep={(way) => stepSuggestion(taskId, way)}
          onAcross={() => addToday(taskId)}
          onDay={(day) => toDay(taskId, day)}
          onOpen={() => router.push(`/tasks/${taskId}`)}
        />
      </SuggestionCard>
    )
  }

  const waiting = tasks.find((item) => item.entry.id === waitingId)?.entry ?? suggestions.find((item) => item.task.id === waitingId)?.task
  const askDay = waiting && (
    <Section title={'When will you do “' + waiting.title + '”?'}>
      <DayPicker
        label="Move it to"
        today={today()}
        value={null}
        later
        onChange={(day) => {
          if (day) toDay(waitingId, day)
          setWaitingId('')
        }}
      />
      <View style={{ alignItems: 'flex-start' }}>
        <Button label="Leave it where it was" kind="quiet" onPress={() => setWaitingId('')} />
      </View>
    </Section>
  )
  return (
    <DragPage targets={targets} onDrop={drop} footer={askDay}>
      <LoadMeter load={load} onBudget={(minutes) => act(() => service.setBudget({ ...at(), minutes }))} />
      <Problem message={problem} />
      <Section title="Today’s tasks">
        <DragList id="today">
          {tasks.map(planned)}
          {tasks.length === 0 && <Note>No tasks in today yet. Add one from below, or drag it here.</Note>}
        </DragList>
      </Section>
      <Section title="Suggested for today">
        <DragList id="suggested">
          {suggestions.map(suggested)}
          {suggestions.length === 0 && <Note>No suggestions right now.</Note>}
        </DragList>
      </Section>
      <Button label="Finish review" kind="main" onPress={finish} />
    </DragPage>
  )
}

export default Review
