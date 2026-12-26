import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { duration } from '../format.ts'
import type { Routine, RoutineItem } from '../schema.ts'
import { useStyles } from './internal/look.tsx'
import { radius, space, type Colors } from '../theme.ts'
import { Button, Chips, Field, Problem, Stepper } from './internal/parts.tsx'

const blank: RoutineItem = { kind: 'activity', title: '', minutes: 10, preparation: false }

// Where an item goes, in one choice: before the work, after it, or as a break.
type Sort = 'before' | 'after' | 'break'
const sorts: { value: Sort; label: string }[] = [
  { value: 'before', label: 'Before your tasks' },
  { value: 'after', label: 'After them' },
  { value: 'break', label: 'A break' },
]

type Props = {
  // Leave it out to make a new one.
  routine?: Routine
  // Saves it, and returns why not when it's refused.
  onSave: (title: string, items: RoutineItem[]) => string
  onCancel: () => void
}

// Names a routine and lists what is in it.
export function RoutineForm({ routine, onSave, onCancel }: Props) {
  const styles = useStyles(makeStyles)
  const [title, setTitle] = useState(routine?.title ?? '')
  const [items, setItems] = useState(routine?.items ?? [blank])
  const [problem, setProblem] = useState('')

  function edit(place: number, changes: Partial<RoutineItem>) {
    setItems(items.map((item, i) => {
      if (i !== place) return item
      return { ...item, ...changes }
    }))
  }

  function save() {
    const named = items.every((item) => item.title.trim() !== '')
    if (title.trim() === '' || !named) {
      setProblem('Give the routine and each item a name.')
      return
    }
    setProblem(onSave(title, items))
  }

  return (
    <View style={styles.form}>
      <Field label="Routine" value={title} onChangeText={setTitle} maxLength={60} />
      {items.map((item, i) => (
        <View key={i} style={styles.item}>
          <Field label={'Item ' + (i + 1)} value={item.title} onChangeText={(text) => edit(i, { title: text })} maxLength={200} />
          <Chips label="When" bare options={sorts} value={sortOf(item)} onChange={(sort) => edit(i, fieldsFor(sort))} />
          <Stepper label="Time for it" value={item.minutes} text={duration(item.minutes)} step={5} min={5} max={480} onChange={(minutes) => edit(i, { minutes })} />
          {items.length > 1 && <Button label={'Remove item ' + (i + 1)} kind="danger" onPress={() => setItems(items.filter((_, other) => other !== i))} />}
        </View>
      ))}
      <Button label="Add an item" disabled={items.length >= 20} onPress={() => setItems([...items, blank])} />
      <Problem message={problem} />
      <View style={styles.row}>
        <Button label="Save routine" kind="main" onPress={save} />
        <Button label="Cancel" kind="quiet" onPress={onCancel} />
      </View>
    </View>
  )
}

function sortOf(item: RoutineItem): Sort {
  if (item.kind === 'break') return 'break'
  if (item.preparation) return 'before'
  return 'after'
}

function fieldsFor(sort: Sort): Pick<RoutineItem, 'kind' | 'preparation'> {
  if (sort === 'break') return { kind: 'break', preparation: false }
  return { kind: 'activity', preparation: sort === 'before' }
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  form: { gap: space.lg, padding: space.lg, borderRadius: radius.md, borderWidth: 1, borderColor: colors.accent, backgroundColor: colors.surface },
  item: { gap: space.md, paddingTop: space.lg, borderTopWidth: 1, borderTopColor: colors.line },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
})
