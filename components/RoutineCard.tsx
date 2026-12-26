import { StyleSheet, Text, View } from 'react-native'
import { duration } from '../format.ts'
import type { Routine } from '../schema.ts'
import { useStyles } from './internal/look.tsx'
import { digits, radius, space, type Colors } from '../theme.ts'
import { Button, ConfirmButton } from './internal/parts.tsx'

type Props = {
  routine: Routine
  // Whether it goes into each new day by itself.
  opening: boolean
  onLoad: () => void
  onEdit: () => void
  onOpening: () => void
  onRemove: () => void
}

// A routine and what is in it.
export function RoutineCard({ routine, opening, onLoad, onEdit, onOpening, onRemove }: Props) {
  const styles = useStyles(makeStyles)
  let openingLabel = 'Start each day with it'
  if (opening) openingLabel = 'Stop starting days with it'
  return (
    <View style={styles.card}>
      <View>
        <Text style={styles.title}>{routine.title}</Text>
        <Text style={styles.note}>{summary(routine, opening)}</Text>
      </View>
      <View>
        {routine.items.map((item, i) => (
          <View key={i} style={styles.item}>
            <Text style={styles.itemTitle}>{item.title}</Text>
            <Text style={[styles.note, digits]}>{duration(item.minutes)}</Text>
          </View>
        ))}
      </View>
      <View style={styles.row}>
        <Button label="Add to today" kind="main" onPress={onLoad} />
        <Button label="Edit" onPress={onEdit} />
        <Button label={openingLabel} onPress={onOpening} />
      </View>
      <ConfirmButton label="Delete routine" ask={'Delete ' + routine.title + '? What it already added to a day stays.'} yes="Delete" onConfirm={onRemove} />
    </View>
  )
}

function summary(routine: Routine, opening: boolean) {
  let minutes = 0
  for (const item of routine.items) minutes += item.minutes
  if (opening) return duration(minutes) + ' · Starts each day'
  return duration(minutes)
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  card: { gap: space.md, padding: space.lg, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  title: { fontSize: 17, lineHeight: 23, fontWeight: '700', color: colors.ink },
  note: { fontSize: 14, lineHeight: 20, color: colors.muted },
  item: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 32 },
  itemTitle: { flex: 1, fontSize: 15, lineHeight: 20, color: colors.ink },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
})
