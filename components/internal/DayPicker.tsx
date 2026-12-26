import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { presets } from '../../calendar.ts'
import { dayLabel, readDay } from '../../format.ts'
import { space } from '../../theme.ts'
import { Button, Chips, Field, Problem } from './parts.tsx'

type Props = {
  label: string
  today: string
  // Undefined when there is no one answer yet, such as for several tasks.
  value: string | null | undefined
  onChange: (day: string | null) => void
  // Offers a way to have no day at all, in these words.
  none?: string
  // Leaves today out, for something that has to wait.
  later?: boolean
}

const OTHER = 'other'
const NONE = 'none'

// Picks a day: a few near ones, or any date typed in.
export function DayPicker({ label, today, value, onChange, none, later = false }: Props) {
  const [typing, setTyping] = useState(false)
  const [text, setText] = useState('')
  const [problem, setProblem] = useState('')
  const near = nearDays(today, later)
  const options = near.map((item) => ({ value: item.day, label: item.label }))
  if (none) options.unshift({ value: NONE, label: none })

  // A day of its own, chosen earlier, is shown as a choice too.
  const known = value === null || value === undefined || near.some((item) => item.day === value)
  if (!known) options.push({ value, label: dayLabel(value, today) })
  options.push({ value: OTHER, label: 'Another day…' })

  function choose(next: string) {
    setProblem('')
    setTyping(next === OTHER)
    if (next === OTHER) return
    if (next === NONE) onChange(null)
    else onChange(next)
  }

  function use() {
    const day = readDay(text)
    if (!day) {
      setProblem('Write the date as year, month and day, such as ' + today + '.')
      return
    }
    setTyping(false)
    setText('')
    onChange(day)
  }

  let chosen = ''
  if (value === null && none) chosen = NONE
  if (value) chosen = value
  if (typing) chosen = OTHER

  return (
    <View style={styles.picker}>
      <Chips label={label} options={options} value={chosen} onChange={choose} />
      {typing && (
        <View style={styles.other}>
          <View style={styles.date}>
            <Field label="Date" placeholder={today} value={text} onChangeText={setText} onSubmitEditing={use} />
          </View>
          <Button label="Use this day" onPress={use} />
        </View>
      )}
      <Problem message={problem} />
    </View>
  )
}

// On a Sunday, “This week” is today as well. Each day is offered once.
function nearDays(today: string, later: boolean) {
  const all = presets(today)
  return all.filter((item, i) => {
    if (later && item.day === today) return false
    return all.findIndex((other) => other.day === item.day) === i
  })
}

const styles = StyleSheet.create({
  picker: { gap: space.sm },
  other: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: space.sm },
  date: { flexGrow: 1, minWidth: 160 },
})
