import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { readDump, type Caught } from '../capture.ts'
import { clockTime, dayLabel, duration, momentOf, plural } from '../format.ts'
import { ChoiceBox } from './internal/ChoiceBox.tsx'
import { spacePresses } from './internal/keys.ts'
import { useStyles } from './internal/look.tsx'
import { space, type Colors } from '../theme.ts'
import { Button, Field, Note, Problem } from './internal/parts.tsx'

export type Dumped = { title: string; estimate: number | null; scheduledDate: string | null; pinnedAt: number | null }

type Props = {
  today: string
  // The day for a line that names none.
  usualDay: string | null
  // Adds them all, and returns why not when they're refused.
  onAdd: (items: Dumped[]) => string
}

// Write, or dictate with the keyboard's microphone, everything on your mind. Yatma shows what it
// read from each line, and adds only what stays ticked.
export function BrainDump({ today, usualDay, onAdd }: Props) {
  const styles = useStyles(makeStyles)
  const [text, setText] = useState('')
  const [left, setLeft] = useState<number[]>([])
  const [problem, setProblem] = useState('')
  const caught = readDump(text, today)
  const chosen = caught.filter((_, i) => !left.includes(i)).map(dumped)

  function dumped({ title, minutes, day, time }: Caught): Dumped {
    // A time with no day means today.
    let scheduledDate = day ?? usualDay
    if (day === null && time !== null) scheduledDate = today
    let pinnedAt: number | null = null
    if (time !== null && scheduledDate === today) pinnedAt = momentOf(today, time)
    return { title, estimate: minutes, scheduledDate, pinnedAt }
  }

  function write(next: string) {
    setText(next)
    setLeft([])
    setProblem('')
  }

  function toggle(place: number) {
    if (left.includes(place)) setLeft(left.filter((other) => other !== place))
    else setLeft([...left, place])
  }

  function add() {
    const why = onAdd(chosen)
    setProblem(why)
    if (why === '') write('')
  }

  return (
    <View style={styles.form}>
      <Field
        label="What’s on your mind?"
        hint="One thing to a line. Add “30 min”, “tomorrow” or “at 2pm” if you like."
        value={text}
        onChangeText={write}
        maxLength={4000}
        multiline
      />
      {caught.map((item, i) => {
        const chosenHere = !left.includes(i)
        return (
          <Pressable
            key={i}
            onPress={() => toggle(i)}
            accessibilityRole="checkbox"
            accessibilityLabel={item.title}
            aria-checked={chosenHere}
            {...spacePresses(() => toggle(i))}
            style={({ pressed }) => [styles.line, pressed && styles.pressed]}
          >
            <ChoiceBox chosen={chosenHere} />
            <View style={styles.words}>
              <Text style={[styles.title, !chosenHere && styles.out]}>{item.title}</Text>
              <Note>{said(dumped(item), item, today)}</Note>
            </View>
          </Pressable>
        )
      })}
      <Problem message={problem} />
      {chosen.length > 0 && (
        <View style={styles.row}>
          <Button label={'Add ' + plural(chosen.length, 'task', 'tasks')} kind="main" onPress={add} />
        </View>
      )}
    </View>
  )
}

function said({ estimate, scheduledDate, pinnedAt }: Dumped, { time }: Caught, today: string) {
  const parts = ['No day']
  if (scheduledDate) parts[0] = dayLabel(scheduledDate, today)
  if (estimate) parts.push(duration(estimate))
  if (pinnedAt !== null) parts.push('at ' + clockTime(pinnedAt))
  else if (time !== null) parts.push('a time is only kept for today')
  return parts.join(' · ')
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  form: { gap: space.sm },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 56 },
  words: { flex: 1 },
  title: { fontSize: 16, lineHeight: 21, fontWeight: '600', color: colors.ink },
  out: { color: colors.muted, textDecorationLine: 'line-through' },
  row: { flexDirection: 'row' },
  pressed: { opacity: 0.6 },
})
