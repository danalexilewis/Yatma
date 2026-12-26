import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import type { Results } from '../contracts.ts'
import { duration } from '../format.ts'
import { space } from '../theme.ts'
import { DayPicker } from './internal/DayPicker.tsx'
import { Button, Problem, Stepper } from './internal/parts.tsx'

type Placed = Results['viewDay']['stack'][number]
type Way = 'up' | 'down' | 'top' | 'bottom'

type Props = {
  item: Placed
  today: string
  // Its place in the stack, so it can't move past either end.
  first: boolean
  last: boolean
  // Why the last thing asked for was refused.
  problem: string
  onPlay: () => void
  onPause: () => void
  onMove: (to: Way) => void
  onResize: (minutes: number) => void
  onLater: (minutes?: number) => void
  onDefer: (day: string) => void
  onRemove: () => void
  // Opens the task behind the item.
  onOpen: () => void
}

// Everything you can do with an item in today's stack.
export function StackMenu({ item, today, first, last, problem, ...on }: Props) {
  const [deferring, setDeferring] = useState(false)
  const { entry, running, left } = item

  function later() {
    // One that has run out needs more time before it can wait at the bottom.
    if (left === 0) on.onLater(10)
    else on.onLater()
  }

  return (
    <View style={styles.menu}>
      <View style={styles.row}>
        {running && <Button label="Pause" kind="main" onPress={on.onPause} />}
        {!running && <Button label="Start" kind="main" onPress={on.onPlay} />}
        <Button label="Up" disabled={first} onPress={() => on.onMove('up')} />
        <Button label="Down" disabled={last} onPress={() => on.onMove('down')} />
        <Button label="To the top" disabled={first} onPress={() => on.onMove('top')} />
        <Button label={laterLabel(left)} disabled={last && left > 0 && !running} onPress={later} />
      </View>
      <Stepper label="Time for it" value={entry.minutes} text={duration(entry.minutes)} step={5} min={5} max={480} onChange={on.onResize} />
      <View style={styles.row}>
        {entry.kind === 'task' && <Button label="Open task" onPress={on.onOpen} />}
        {entry.kind === 'task' && <Button label="Another day" disabled={running} onPress={() => setDeferring(!deferring)} />}
        <Button label={removeLabel(entry.kind)} kind="danger" disabled={running} onPress={on.onRemove} />
      </View>
      {deferring && !running && (
        <DayPicker
          label="Move it to"
          today={today}
          value={null}
          later
          onChange={(day) => {
            if (day) on.onDefer(day)
          }}
        />
      )}
      <Problem message={problem} />
    </View>
  )
}

function laterLabel(left: number) {
  if (left === 0) return 'Later, with 10 min more'
  return 'Do it last'
}

function removeLabel(kind: Placed['entry']['kind']) {
  if (kind === 'break') return 'Skip this break'
  return 'Take off today'
}

const styles = StyleSheet.create({
  menu: { gap: space.lg },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
})
