import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { duration } from '../format.ts'
import { useStyles } from './internal/look.tsx'
import { radius, space, type Colors } from '../theme.ts'
import { Button, Problem, Stepper } from './internal/parts.tsx'

type Props = {
  title: string
  // How long it is said to have taken, in minutes, if anybody has.
  took: number | null
  // Says how long it took, or takes the time away with null. Returns why not.
  onTook: (minutes: number | null) => string
  onClose: () => void
}

// Says a task is finished, once it already is, and offers to change how long it took.
export function FinishedNote({ title, took, onTook, onClose }: Props) {
  const styles = useStyles(makeStyles)
  const [changing, setChanging] = useState(false)
  const [minutes, setMinutes] = useState(0)
  const [problem, setProblem] = useState('')

  function open() {
    setMinutes(took ?? 15)
    setChanging(true)
  }

  function save(next: number | null) {
    const why = onTook(next)
    setProblem(why)
    if (why === '') setChanging(false)
  }

  let action = 'Add a time'
  let said = 'Finished: ' + title
  if (took !== null) {
    action = 'Change time'
    said += ' · ' + duration(took)
  }
  return (
    <View style={styles.card}>
      <Text accessibilityLiveRegion="polite" style={styles.said}>
        {said}
      </Text>
      {!changing && (
        <View style={styles.row}>
          <Button label={action} onPress={open} />
          <Button label="Close" kind="quiet" onPress={onClose} />
        </View>
      )}
      {changing && (
        <>
          <Stepper label="It took" value={minutes} text={duration(minutes)} step={5} min={1} max={1440} onChange={setMinutes} />
          <View style={styles.row}>
            <Button label="Save time" kind="main" onPress={() => save(minutes)} />
            {took !== null && <Button label="Leave it out" onPress={() => save(null)} />}
          </View>
        </>
      )}
      <Problem message={problem} />
    </View>
  )
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  card: { gap: space.sm, padding: space.lg, borderRadius: radius.md, borderWidth: 1, borderColor: colors.accent, backgroundColor: colors.surface },
  said: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.ink },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
})
