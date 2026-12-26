import { StyleSheet, Text, View } from 'react-native'
import type { Results } from '../contracts.ts'
import { duration } from '../format.ts'
import { useStyles } from './internal/look.tsx'
import { digits, radius, space, type Colors } from '../theme.ts'
import { Stepper } from './internal/parts.tsx'

type Load = Results['viewDay']['load']

type Props = { load: Load; onBudget: (minutes: number) => void }

// How much of the time you have for tasks is spoken for.
export function LoadMeter({ load, onBudget }: Props) {
  const styles = useStyles(makeStyles)
  const { planned, budget, left } = load
  let share = 1
  if (budget > 0) share = Math.min(1, planned / budget)
  if (planned === 0) share = 0
  const over = left < 0
  return (
    <View style={styles.meter}>
      <Stepper label="Time free for tasks" value={budget} text={duration(budget)} step={30} min={0} max={960} onChange={onBudget} />
      <View style={styles.track}>
        <View style={[styles.fill, over && styles.over, { width: `${share * 100}%` }]} />
      </View>
      <Text style={[styles.words, digits, over && styles.overWords]}>{summary(planned, left)}</Text>
    </View>
  )
}

function summary(planned: number, left: number) {
  if (left < 0) return duration(planned) + ' planned · ' + duration(-left) + ' more than you have'
  return duration(planned) + ' planned · ' + duration(left) + ' left'
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  meter: { gap: space.md },
  track: { height: 10, borderRadius: radius.pill, overflow: 'hidden', backgroundColor: colors.line },
  fill: { height: 10, borderRadius: radius.pill, backgroundColor: colors.accent },
  over: { backgroundColor: colors.danger },
  words: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: colors.accent },
  overWords: { color: colors.danger },
})
