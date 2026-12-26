import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import type { Results } from '../contracts.ts'
import { quadrants } from '../domains/tasks.domain.ts'
import type { Quadrant } from '../schema.ts'
import { useColors, useStyles } from './internal/look.tsx'
import { quadrantWords, radius, space, type Colors } from '../theme.ts'
import { Button } from './internal/parts.tsx'

type Row = Results['listTasks'][number]

type Props = {
  rows: Row[]
  onSort: (taskId: string, quadrant: Quadrant | null) => void
  onOpen: (taskId: string) => void
}

// Four boxes for how important a task is and how soon it's needed. Choose a task, then its box.
export function MatrixBoard({ rows, onSort, onOpen }: Props) {
  const styles = useStyles(makeStyles)
  const [chosenId, setChosenId] = useState('')
  const chosen = rows.find((row) => row.task.id === chosenId)
  const unsorted = rows.filter((row) => row.task.quadrant === null)

  function sort(quadrant: Quadrant | null) {
    if (chosen) onSort(chosen.task.id, quadrant)
    setChosenId('')
  }

  function pick(row: Row) {
    if (row.task.id === chosenId) setChosenId('')
    else setChosenId(row.task.id)
  }

  return (
    <View style={styles.board}>
      <View style={styles.bar}>
        <Text style={styles.asking} numberOfLines={2}>
          {asking(chosen)}
        </Text>
        <Button label="Open" disabled={!chosen} onPress={() => onOpen(chosenId)} />
      </View>
      <View style={styles.grid}>
        {quadrants.map((quadrant) => (
          <Box
            key={quadrant}
            quadrant={quadrant}
            rows={rows.filter((row) => row.task.quadrant === quadrant)}
            chosen={chosen}
            onPick={pick}
            onSort={() => sort(quadrant)}
          />
        ))}
      </View>
      <View style={[styles.box, styles.unsorted]}>
        <View style={styles.head}>
          <Text style={styles.name}>Not sorted yet</Text>
          <Text style={styles.hint}>{unsortedHint(unsorted.length)}</Text>
        </View>
        {unsorted.map((row) => (
          <Item key={row.task.id} row={row} chosen={row === chosen} onPress={() => pick(row)} />
        ))}
        {chosen && chosen.task.quadrant !== null && <Button label="Take off the matrix" kind="quiet" onPress={() => sort(null)} />}
      </View>
    </View>
  )
}

function asking(chosen?: Row) {
  if (!chosen) return 'Choose a task, then the box it belongs in.'
  return 'Where does “' + chosen.task.title + '” go?'
}

function unsortedHint(count: number) {
  if (count === 0) return 'Every open task has a box'
  return 'Is it important? Is it needed soon?'
}

type BoxProps = { quadrant: Quadrant; rows: Row[]; chosen?: Row; onPick: (row: Row) => void; onSort: () => void }

function Box({ quadrant, rows, chosen, onPick, onSort }: BoxProps) {
  const styles = useStyles(makeStyles)
  const { quadrants } = useColors()
  const { label, hint } = quadrantWords[quadrant]
  const { color, wash } = quadrants[quadrant]
  const ready = chosen !== undefined && chosen.task.quadrant !== quadrant
  let action = label + ': ' + hint
  if (ready) action = 'Move to ' + label
  return (
    <View style={[styles.box, styles.quarter, { backgroundColor: wash }, ready && { borderColor: color }]}>
      <Pressable onPress={onSort} disabled={!ready} accessibilityRole="button" accessibilityLabel={action} style={styles.head}>
        <Text style={[styles.name, { color }]}>{label}</Text>
        {ready && <Text style={[styles.hint, styles.here, { color }]}>Put it here</Text>}
        {!ready && <Text style={styles.hint}>{hint}</Text>}
      </Pressable>
      {rows.map((row) => (
        <Item key={row.task.id} row={row} chosen={row === chosen} onPress={() => onPick(row)} />
      ))}
    </View>
  )
}

function Item({ row, chosen, onPress }: { row: Row; chosen: boolean; onPress: () => void }) {
  const styles = useStyles(makeStyles)
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      aria-selected={chosen}
      style={({ pressed }) => [styles.item, chosen && styles.chosen, pressed && styles.pressed]}
    >
      <Text style={styles.itemTitle}>{row.task.title}</Text>
    </Pressable>
  )
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  board: { gap: space.md },
  bar: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48 },
  asking: { flex: 1, fontSize: 15, lineHeight: 21, color: colors.ink },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  box: { gap: space.sm, padding: space.sm, borderRadius: radius.md, borderWidth: 2, borderColor: 'transparent' },
  // Two to a row, less half the gap between them.
  quarter: { flexBasis: '48%', flexGrow: 1, minHeight: 172 },
  unsorted: { minHeight: 100, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.border },
  head: { minHeight: 44, justifyContent: 'center', paddingHorizontal: space.xs },
  name: { fontSize: 16, lineHeight: 21, fontWeight: '700', color: colors.ink },
  hint: { fontSize: 12, lineHeight: 17, color: colors.muted },
  here: { fontWeight: '700' },
  item: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: space.sm,
    paddingVertical: space.sm,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  chosen: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  pressed: { opacity: 0.6 },
  itemTitle: { fontSize: 14, lineHeight: 19, fontWeight: '500', color: colors.ink },
})
