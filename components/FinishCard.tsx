import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { duration } from '../format.ts'
import { useStyles } from './internal/look.tsx'
import { radius, space, type Colors } from '../theme.ts'
import { Button, Stepper } from './internal/parts.tsx'

type Props = {
  title: string
  // What the clock counted, in minutes.
  counted: number
  // Called with the minutes it really took, or without any.
  onFinish: (minutes?: number) => void
  onCancel: () => void
}

// Asks how long a task really took. The clock's answer is filled in, and you can leave it out.
export function FinishCard({ title, counted, onFinish, onCancel }: Props) {
  const styles = useStyles(makeStyles)
  const [minutes, setMinutes] = useState(Math.max(1, counted))
  return (
    <View style={styles.card}>
      <View>
        <Text style={styles.title}>How long did it take?</Text>
        <Text style={styles.note}>{title}</Text>
      </View>
      <Stepper label={from(counted)} value={minutes} text={duration(minutes)} step={5} min={1} max={1440} onChange={setMinutes} />
      <View style={styles.row}>
        <Button label="Finish" kind="main" onPress={() => onFinish(minutes)} />
        <Button label="Finish without a time" onPress={() => onFinish()} />
        <Button label="Not done yet" kind="quiet" onPress={onCancel} />
      </View>
    </View>
  )
}

function from(counted: number) {
  if (counted === 0) return 'Your guess'
  return 'The clock says ' + duration(counted)
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  card: { gap: space.md, padding: space.lg, borderRadius: radius.md, borderWidth: 1, borderColor: colors.accent, backgroundColor: colors.surface },
  title: { fontSize: 17, lineHeight: 23, fontWeight: '700', color: colors.ink },
  note: { fontSize: 14, lineHeight: 20, color: colors.muted },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
})
