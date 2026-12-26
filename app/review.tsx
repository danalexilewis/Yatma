import { router } from 'expo-router'
import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { at, attempt, change, service, today, useWorkspace } from '../client.ts'
import { LoadMeter } from '../components/LoadMeter.tsx'
import { SuggestionCard } from '../components/SuggestionCard.tsx'
import { MinusIcon } from '../components/internal/Icons.tsx'
import { Page } from '../components/internal/Page.tsx'
import { Button, IconButton, Note, Problem, Section, Stepper } from '../components/internal/parts.tsx'
import type { Results } from '../contracts.ts'
import { duration } from '../format.ts'
import { colors, radius, space } from '../theme.ts'

type Placed = Results['viewDay']['stack'][number]

// Makes today fit the time there is: take tasks off, resize them, or bring one in.
export function Review() {
  useWorkspace()
  const [problem, setProblem] = useState('')
  const { stack, load } = service.viewDay(at())
  const tasks = stack.filter((item) => item.entry.kind === 'task')
  const suggestions = service.listSuggestions({ today: today() })

  function act(action: () => void) {
    setProblem(attempt(() => change(action)))
  }

  function finish() {
    change(() => service.finishReview(at()))
    router.replace('/')
  }

  return (
    <Page>
      <LoadMeter load={load} onBudget={(minutes) => act(() => service.setBudget({ ...at(), minutes }))} />
      <Problem message={problem} />
      <Section title="Today’s tasks">
        {tasks.map((item) => (
          <Planned
            key={item.entry.id}
            item={item}
            onResize={(minutes) => act(() => service.resizeEntry({ ...at(), entryId: item.entry.id, minutes }))}
            onRemove={() => act(() => service.removeEntry({ ...at(), entryId: item.entry.id }))}
          />
        ))}
        {tasks.length === 0 && <Note>No tasks in today yet.</Note>}
      </Section>
      <Section title="Suggested for today">
        {suggestions.map((suggestion) => (
          <SuggestionCard
            key={suggestion.task.id}
            suggestion={suggestion}
            onAdd={() => act(() => service.addToDay({ ...at(), taskId: suggestion.task.id, place: 'end' }))}
            onOpen={() => router.push(`/tasks/${suggestion.task.id}`)}
          />
        ))}
        {suggestions.length === 0 && <Note>No suggestions right now.</Note>}
      </Section>
      <Button label="Finish review" kind="main" onPress={finish} />
    </Page>
  )
}

export default Review

function Planned({ item, onResize, onRemove }: { item: Placed; onResize: (minutes: number) => void; onRemove: () => void }) {
  const { entry, running } = item
  return (
    <View style={styles.card}>
      <View style={styles.line}>
        <Text style={styles.title}>{entry.title}</Text>
        <IconButton label={'Take ' + entry.title + ' off today'} disabled={running} onPress={onRemove}>
          <MinusIcon size={20} color={colors.muted} />
        </IconButton>
      </View>
      <Stepper label="Time for it" value={entry.minutes} text={duration(entry.minutes)} step={5} min={5} max={480} onChange={onResize} />
    </View>
  )
}

const styles = StyleSheet.create({
  card: { gap: space.xs, padding: space.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  title: { flex: 1, fontSize: 16, lineHeight: 21, fontWeight: '600', color: colors.ink },
})
