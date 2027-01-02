import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import type { Results } from '../contracts.ts'
import { duration, readTime } from '../format.ts'
import { space } from '../theme.ts'
import { DayPicker } from './internal/DayPicker.tsx'
import { Button, Field, Problem, Stepper } from './internal/parts.tsx'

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
  onLater: () => void
  onDefer: (day: string) => void
  onRemove: () => void
  // Holds it to a time, in minutes after midnight, or lets it go with null.
  onPin: (minutes: number | null) => void
  // Opens the task behind the item.
  onOpen: () => void
}

// Everything you can do with an item in today's stack.
export function StackMenu({ item, today, first, last, problem, ...on }: Props) {
  const [deferring, setDeferring] = useState(false)
  const { entry, running, left } = item
  const pinned = entry.pinnedAt !== null
  const [pinning, setPinning] = useState(false)
  const [time, setTime] = useState('')
  const [wrong, setWrong] = useState('')

  function pin() {
    const minutes = readTime(time)
    if (minutes === undefined) {
      setWrong('Write a time, such as 14:00 or 2pm.')
      return
    }
    setWrong('')
    setPinning(false)
    on.onPin(minutes)
  }

  return (
    <View style={styles.menu}>
      <View style={styles.row}>
        {running && <Button label="Pause" kind="main" onPress={on.onPause} />}
        {!running && <Button label="Start" kind="main" onPress={on.onPlay} />}
        {!pinned && <Button label="Up" disabled={first} onPress={() => on.onMove('up')} />}
        {!pinned && <Button label="Down" disabled={last} onPress={() => on.onMove('down')} />}
        {!pinned && <Button label="To the top" disabled={first} onPress={() => on.onMove('top')} />}
        {!pinned && <Button label={laterLabel(left)} disabled={last && left > 0 && !running} onPress={on.onLater} />}
        {!pinned && <Button label="Pin to a time" expanded={pinning} onPress={() => setPinning(!pinning)} />}
        {pinned && <Button label="Unpin" onPress={() => on.onPin(null)} />}
      </View>
      {pinning && !pinned && (
        <View style={styles.menu}>
          <Field label="At what time?" placeholder="14:00" value={time} onChangeText={setTime} maxLength={8} onSubmitEditing={pin} />
          <Problem message={wrong} />
          <View style={styles.row}>
            <Button label="Pin it" kind="main" onPress={pin} />
          </View>
        </View>
      )}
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
