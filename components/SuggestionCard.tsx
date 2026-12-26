import type { ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import type { Results } from '../contracts.ts'
import { duration } from '../format.ts'
import { enterPresses } from './internal/keys.ts'
import { useStyles } from './internal/look.tsx'
import { radius, space, type Colors } from '../theme.ts'
import { Cover } from './internal/Cover.tsx'
import { DragHandle, DragRow } from './internal/Drag.tsx'
import { PlusIcon } from './internal/Icons.tsx'
import { IconButton } from './internal/parts.tsx'
import { SwipeRow, type SwipeAction } from './internal/SwipeRow.tsx'

type Suggestion = Results['listSuggestions'][number]

const reasons: Record<Suggestion['why'], string> = {
  reply: 'A reply came',
  followUp: 'Time to follow up',
  returned: 'You took it off today',
  carryover: 'Left over from the last few days',
  priority: 'Important, with no day yet',
}

type Props = {
  suggestion: Suggestion
  onAdd: () => void
  onOpen: () => void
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

// A task that might belong in today, and why. Drag it by its handle into today's tasks.
export function SuggestionCard({ suggestion, onAdd, onOpen, open, onToggle, onStep, right, left, swiped, onSwipe, children }: Props) {
  const styles = useStyles(makeStyles)
  const { task, project, why } = suggestion
  let reason = reasons[why]
  if (task.estimate) reason += ' · ' + duration(task.estimate)
  return (
    <DragRow id={task.id}>
      <View style={styles.card}>
        <SwipeRow right={right} left={left} open={swiped && !open} onOpen={onSwipe}>
          <View style={styles.line}>
            <Cover task={task} project={project} size={36} />
            <Pressable onPress={onOpen} accessibilityRole="link" {...enterPresses(onOpen)} style={({ pressed }) => [styles.words, pressed && styles.pressed]}>
              <Text style={styles.title}>{task.title}</Text>
              <Text style={styles.why}>{reason}</Text>
            </Pressable>
            <IconButton label={'Add ' + task.title + ' to today'} filled onPress={onAdd}>
              <PlusIcon size={20} />
            </IconButton>
            <DragHandle id={task.id} title={task.title} open={open} onToggle={onToggle} onStep={onStep} />
          </View>
        </SwipeRow>
        {open && <View style={styles.menu}>{children}</View>}
      </View>
    </DragRow>
  )
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  card: { borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 64,
    paddingVertical: space.sm,
    paddingLeft: space.md,
    paddingRight: space.xs,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  words: { flex: 1, gap: 2, minHeight: 44, justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  title: { fontSize: 16, lineHeight: 21, fontWeight: '600', color: colors.ink },
  why: { fontSize: 13, lineHeight: 18, color: colors.muted },
  menu: { gap: space.md, padding: space.lg, borderTopWidth: 1, borderTopColor: colors.line },
})
