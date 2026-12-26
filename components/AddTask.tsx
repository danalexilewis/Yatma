import { useState } from 'react'
import { StyleSheet, TextInput, View } from 'react-native'
import { colors, radius, space } from '../theme.ts'
import { Button, Problem } from './internal/parts.tsx'

type Props = {
  // Adds the task, and returns why not when it's refused.
  onAdd: (title: string) => string
}

// One line for a new task. It stays ready for the next one.
export function AddTask({ onAdd }: Props) {
  const [title, setTitle] = useState('')
  const [problem, setProblem] = useState('')

  function add() {
    if (title.trim() === '') {
      setProblem('Write what needs doing first.')
      return
    }
    const why = onAdd(title.trim())
    setProblem(why)
    if (why === '') setTitle('')
  }

  return (
    <View style={styles.form}>
      <View style={styles.line}>
        <TextInput
          accessibilityLabel="New task"
          placeholder="What needs doing?"
          placeholderTextColor={colors.muted}
          value={title}
          onChangeText={setTitle}
          onSubmitEditing={add}
          submitBehavior="submit"
          maxLength={200}
          style={styles.input}
        />
        <Button label="Add task" kind="main" onPress={add} />
      </View>
      <Problem message={problem} />
    </View>
  )
}

const styles = StyleSheet.create({
  form: { gap: space.sm },
  line: { flexDirection: 'row', gap: space.sm },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    paddingHorizontal: space.md,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    fontSize: 16,
    color: colors.ink,
  },
})
