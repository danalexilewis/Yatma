import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import type { Task } from '../schema.ts'
import { useColors, useStyles } from './internal/look.tsx'
import { space, type Colors } from '../theme.ts'
import { DoneCircle } from './internal/DoneCircle.tsx'
import { CloseIcon } from './internal/Icons.tsx'
import { Button, Field, IconButton } from './internal/parts.tsx'

type Step = Task['todos'][number]

// The small steps inside a task.
export function Checklist({ steps, onChange }: { steps: Step[]; onChange: (steps: Step[]) => void }) {
  const colors = useColors()
  const styles = useStyles(makeStyles)
  const [text, setText] = useState('')

  function tick(place: number) {
    onChange(steps.map((step, i) => {
      if (i !== place) return step
      return { ...step, done: !step.done }
    }))
  }

  function add() {
    if (text.trim() === '') return
    onChange([...steps, { text: text.trim(), done: false }])
    setText('')
  }

  return (
    <View style={styles.list}>
      {steps.map((step, i) => (
        <View key={i} style={styles.step}>
          <DoneCircle label={step.text} done={step.done} onPress={() => tick(i)} />
          <Text style={[styles.text, step.done && styles.done]}>{step.text}</Text>
          <IconButton label={'Remove ' + step.text} onPress={() => onChange(steps.filter((_, other) => other !== i))}>
            <CloseIcon size={18} color={colors.muted} />
          </IconButton>
        </View>
      ))}
      <View style={styles.add}>
        <View style={styles.grow}>
          <Field label="Another step" value={text} onChangeText={setText} maxLength={200} onSubmitEditing={add} submitBehavior="submit" />
        </View>
        <Button label="Add step" disabled={steps.length >= 50} onPress={add} />
      </View>
    </View>
  )
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  list: { gap: space.xs },
  step: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  text: { flex: 1, fontSize: 16, lineHeight: 22, color: colors.ink },
  done: { textDecorationLine: 'line-through', color: colors.muted },
  add: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm, marginTop: space.sm },
  grow: { flex: 1 },
})
