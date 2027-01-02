import type { ReactNode } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import type { Results } from '../contracts.ts'
import { clockTime, countdown, duration } from '../format.ts'
import { useColors, useStyles } from './internal/look.tsx'
import { digits, radius, space, type Colors } from '../theme.ts'
import { Cover } from './internal/Cover.tsx'
import { DoneCircle } from './internal/DoneCircle.tsx'
import { DragHandle, DragRow } from './internal/Drag.tsx'
import { BreakIcon, PinIcon } from './internal/Icons.tsx'
import { SwipeRow, type SwipeAction } from './internal/SwipeRow.tsx'

type Placed = Results['viewDay']['stack'][number]

type Props = {
  item: Placed
  open: boolean
  onToggle: () => void
  onFinish: () => void
  // Moves it one place, for somebody using the keyboard or a screen reader.
  onStep: (to: 'up' | 'down') => void
  // Quick buttons for a swipe to the right and to the left.
  right: SwipeAction[]
  left: SwipeAction[]
  swiped: boolean
  onSwipe: (swiped: boolean) => void
  // What to show underneath while the row is open.
  children?: ReactNode
}

// One item in today's stack, with when it starts and ends if you work straight down. Drag it by
// its handle, or swipe it for quick buttons.
export function StackRow({ item, open, onToggle, onFinish, onStep, right, left, swiped, onSwipe, children }: Props) {
  const colors = useColors()
  const styles = useStyles(makeStyles)
  const { entry, task, project, running } = item
  return (
    <DragRow id={entry.id}>
      <View style={[styles.row, running && styles.running]}>
        <SwipeRow right={right} left={left} open={swiped && !open} onOpen={onSwipe}>
          <View style={[styles.line, running && styles.runningLine]}>
            <DoneCircle label={'Finish ' + entry.title} done={false} onPress={onFinish} />
            {entry.kind === 'task' && <Cover task={task} project={project} size={36} />}
            {entry.kind === 'break' && <BreakIcon size={22} color={colors.muted} />}
            {entry.pinnedAt !== null && <PinIcon size={18} color={colors.accent} />}
            <View style={styles.words}>
              <Text style={[styles.title, entry.kind === 'break' && styles.light]}>{entry.title}</Text>
              <Text style={[styles.meta, digits]}>{metaOf(item)}</Text>
            </View>
            <DragHandle id={entry.id} title={entry.title} open={open} onToggle={onToggle} onStep={onStep} />
          </View>
        </SwipeRow>
        {open && <View style={styles.menu}>{children}</View>}
      </View>
    </DragRow>
  )
}

function metaOf(item: Placed) {
  const { entry, stops } = item
  let text = timesOf(item)
  if (entry.pinnedAt !== null) text += ' · Pinned to ' + clockTime(entry.pinnedAt)
  if (stops !== null) text += ' · Stops for ' + stops
  return text
}

function timesOf({ entry, running, worked, left, starts, ends }: Placed) {
  if (running && left === 0) return 'Time’s up'
  if (running) return countdown(left) + ' left'
  if (left === 0) return 'Its time has run out'
  let length = duration(entry.minutes)
  if (worked > 0) length = duration(Math.ceil(left / 60000)) + ' left'
  return length + ' · ' + clockTime(starts) + ' to ' + clockTime(ends)
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  row: { borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  running: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 64, paddingVertical: space.xs, paddingRight: space.xs, borderRadius: radius.md, backgroundColor: colors.surface },
  runningLine: { backgroundColor: colors.accentSoft },
  words: { flex: 1, gap: 2 },
  title: { fontSize: 16, lineHeight: 21, fontWeight: '600', color: colors.ink },
  light: { fontWeight: '400', color: colors.muted },
  meta: { fontSize: 13, lineHeight: 18, color: colors.muted },
  menu: { gap: space.lg, padding: space.lg, borderTopWidth: 1, borderTopColor: colors.line },
})
