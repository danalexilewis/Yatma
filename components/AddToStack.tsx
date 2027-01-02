import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { duration, readTime } from '../format.ts'
import { space } from '../theme.ts'
import { Button, Chips, Field, Problem, Stepper } from './internal/parts.tsx'

export type Kind = 'task' | 'activity' | 'break'

const kinds: { value: Kind; label: string }[] = [
  { value: 'task', label: 'Task' },
  { value: 'activity', label: 'Activity' },
  { value: 'break', label: 'Break' },
]
const hints: Record<Kind, string> = {
  task: 'Kept in your task list until it’s done.',
  activity: 'Only for today, such as a call or lunch.',
  break: 'Time away. It doesn’t count as work.',
}

type Props = {
  // Minutes to start from.
  usual: number
  // Adds it, and returns why not when it's refused.
  onAdd: (item: { kind: Kind; title: string; minutes: number; time: number | null }) => string
}

// Writes something new straight into today's stack.
export function AddToStack({ usual, onAdd }: Props) {
  const [kind, setKind] = useState<Kind>('task')
  const [title, setTitle] = useState('')
  const [minutes, setMinutes] = useState(usual)
  const [problem, setProblem] = useState('')
  const [time, setTime] = useState('')

  function add() {
    let name = title.trim()
    if (name === '' && kind === 'break') name = 'Break'
    if (name === '') {
      setProblem('Write what it is first.')
      return
    }
    let pinned: number | null = null
    if (time.trim() !== '') {
      const read = readTime(time)
      if (read === undefined) {
        setProblem('Write a time, such as 14:00 or 2pm, or leave it empty.')
        return
      }
      pinned = read
    }
    const why = onAdd({ kind, title: name, minutes, time: pinned })
    setProblem(why)
    if (why !== '') return
    setTitle('')
    setTime('')
  }

  return (
    <View style={styles.form}>
      <Chips label="What to add" options={kinds} value={kind} onChange={setKind} bare />
      <Field label="What is it?" hint={hints[kind]} value={title} onChangeText={setTitle} maxLength={200} onSubmitEditing={add} />
      <Stepper label="Time for it" value={minutes} text={duration(minutes)} step={5} min={5} max={480} onChange={setMinutes} />
      <Field label="At a time (optional)" placeholder="14:00" value={time} onChangeText={setTime} maxLength={8} onSubmitEditing={add} />
      <Problem message={problem} />
      <Button label="Add to today" kind="main" onPress={add} />
    </View>
  )
}

const styles = StyleSheet.create({ form: { gap: space.md } })
