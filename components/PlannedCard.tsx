import type { ReactNode } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import type { Results } from '../contracts.ts'
import { duration } from '../format.ts'
import { useColors, useStyles } from './internal/look.tsx'
import { radius, space, type Colors } from '../theme.ts'
import { Cover } from './internal/Cover.tsx'
import { DragHandle, DragRow } from './internal/Drag.tsx'
import { MinusIcon } from './internal/Icons.tsx'
import { IconButton, Stepper } from './internal/parts.tsx'
import { SwipeRow, type SwipeAction } from './internal/SwipeRow.tsx'

type Placed = Results['viewDay']['stack'][number]

type Props = {
  item: Placed
  onResize: (minutes: number) => void
  onRemove: () => void
  open: boolean
  onToggle: () => void
  onStep: (to: 'up' | 'down') => void
  right: SwipeAction[]
  left: SwipeAction[]
  swiped: boolean
  onSwipe: (swiped: boolean) => void
  // What to show underneath while its options are open.
  children?: ReactNode
}

// A task already in today, while you review the day. Drag it by its handle to the suggestions.
export function PlannedCard({ item, onResize, onRemove, open, onToggle, onStep, right, left, swiped, onSwipe, children }: Props) {
  const colors = useColors()
  const styles = useStyles(makeStyles)
  const { entry, task, project, running } = item
  return (
    <DragRow id={entry.id}>
      <View style={styles.card}>
        <SwipeRow right={right} left={left} open={swiped && !open} onOpen={onSwipe}>
          <View style={styles.inside}>
            <View style={styles.line}>
              <Cover task={task} project={project} size={36} />
              <Text style={styles.title}>{entry.title}</Text>
              <IconButton label={'Take ' + entry.title + ' off today'} disabled={running} onPress={onRemove}>
                <MinusIcon size={20} color={colors.muted} />
              </IconButton>
              <DragHandle id={entry.id} title={entry.title} open={open} onToggle={onToggle} onStep={onStep} />
            </View>
            <Stepper label="Time for it" value={entry.minutes} text={duration(entry.minutes)} step={5} min={5} max={480} onChange={onResize} />
          </View>
        </SwipeRow>
        {open && <View style={styles.menu}>{children}</View>}
      </View>
    </DragRow>
  )
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  card: { borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  inside: { gap: space.xs, padding: space.md, paddingRight: space.xs, borderRadius: radius.md, backgroundColor: colors.surface },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  title: { flex: 1, fontSize: 16, lineHeight: 21, fontWeight: '600', color: colors.ink },
  menu: { gap: space.md, padding: space.lg, borderTopWidth: 1, borderTopColor: colors.line },
})
