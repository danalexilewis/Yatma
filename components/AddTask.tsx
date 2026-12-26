import { useEffect, useRef, useState } from 'react'
import { StyleSheet, TextInput, View, type TextInputInstance } from 'react-native'
import { useColors, useStyles } from './internal/look.tsx'
import { radius, space, type Colors } from '../theme.ts'
import { Button, Problem } from './internal/parts.tsx'

type Props = {
  // Adds the task, and returns why not when it's refused.
  onAdd: (title: string) => string
  // Puts the cursor in the field, for somebody who asked for a new task elsewhere.
  wanted?: boolean
}

// One line for a new task. It stays ready for the next one.
export function AddTask({ onAdd, wanted = false }: Props) {
  const colors = useColors()
  const styles = useStyles(makeStyles)
  const [title, setTitle] = useState('')
  const [problem, setProblem] = useState('')
  const field = useRef<TextInputInstance>(null)

  useEffect(() => {
    if (wanted) field.current?.focus()
  }, [wanted])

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
          ref={field}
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

const makeStyles = (colors: Colors) => StyleSheet.create({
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
