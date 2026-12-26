import { Pressable, StyleSheet, Text, View } from 'react-native'
import type { Results } from '../contracts.ts'
import { dayInWords, dayLabel, duration } from '../format.ts'
import { useColors, useStyles } from './internal/look.tsx'
import { legible, quadrantWords, radius, space, type Colors } from '../theme.ts'
import { ChoiceBox } from './internal/ChoiceBox.tsx'
import { Cover } from './internal/Cover.tsx'
import { DoneCircle } from './internal/DoneCircle.tsx'
import { SwipeRow, type SwipeAction } from './internal/SwipeRow.tsx'
import { enterPresses, spacePresses } from './internal/keys.ts'

type Row = Results['listTasks'][number]

type Props = {
  row: Row
  today: string
  // Leaves out the project's name, on a screen that is all about that project.
  bare?: boolean
  onOpen: () => void
  onTick: () => void
  // While choosing several tasks: whether this is one of them. The whole row then chooses it.
  chosen?: boolean
  onChoose?: () => void
  // Quick buttons for a swipe to the right and to the left.
  right?: SwipeAction[]
  left?: SwipeAction[]
  swiped?: boolean
  onSwipe?: (swiped: boolean) => void
}

// One task in a list. Tick it to finish it, or to open it again. Choose its name for the rest.
export function TaskRow({ row, today, bare = false, onOpen, onTick, chosen = false, onChoose, right, left, swiped = false, onSwipe }: Props) {
  const styles = useStyles(makeStyles)
  const { task } = row
  const closed = task.status === 'done' || task.status === 'cancelled'
  if (onChoose) {
    return (
      <Pressable
        onPress={onChoose}
        accessibilityRole="checkbox"
        accessibilityLabel={task.title}
        aria-checked={chosen}
        {...spacePresses(onChoose)}
        style={({ pressed }) => [styles.row, chosen && styles.chosen, pressed && styles.pressed]}
      >
        <ChoiceBox chosen={chosen} />
        <About row={row} today={today} bare={bare} />
      </Pressable>
    )
  }
  let tick = 'Finish ' + task.title
  if (closed) tick = 'Open ' + task.title + ' again'
  return (
    <SwipeRow right={right} left={left} open={swiped} onOpen={(open) => onSwipe?.(open)}>
      <View style={styles.row}>
        {task.deleted === null && <DoneCircle label={tick} done={task.status === 'done'} onPress={onTick} />}
        {task.deleted !== null && <View style={styles.noTick} />}
        <Pressable onPress={onOpen} accessibilityRole="link" {...enterPresses(onOpen)} style={({ pressed }) => [styles.about, pressed && styles.pressed]}>
          <About row={row} today={today} bare={bare} />
        </Pressable>
      </View>
    </SwipeRow>
  )
}

function About({ row, today, bare }: { row: Row; today: string; bare: boolean }) {
  const colors = useColors()
  const styles = useStyles(makeStyles)
  const { task, project } = row
  const closed = task.status === 'done' || task.status === 'cancelled'
  return (
    <View style={styles.about}>
      <Cover task={task} project={project} size={36} />
      <View style={styles.words}>
        <Text style={[styles.title, closed && styles.closed]}>{task.title}</Text>
        <Text style={styles.meta}>
          {project && !bare && <Text style={{ color: legible(project.color, colors), fontWeight: '600' }}>{project.title} · </Text>}
          {details(row, today).join(' · ')}
        </Text>
      </View>
      {task.quadrant && (
        <Text style={[styles.quadrant, { color: colors.quadrants[task.quadrant].color, backgroundColor: colors.quadrants[task.quadrant].wash }]}>
          {quadrantWords[task.quadrant].label}
        </Text>
      )}
    </View>
  )
}

function details({ task, inToday }: Row, today: string) {
  const list = [task.code]
  if (task.deleted !== null) return [...list, 'Deleted']
  if (task.status === 'done' && task.actual) list.push('Took ' + duration(task.actual))
  if (task.status === 'cancelled' && task.cancelReason !== '') list.push(task.cancelReason)
  if (task.status === 'done' || task.status === 'cancelled') return list
  if (task.status === 'in_progress') list.push('Started')
  if (inToday) list.push('In today')
  if (!inToday && task.scheduledDate) list.push(dayLabel(task.scheduledDate, today))
  if (task.replied) list.push('Reply came')
  if (task.followUpOn) list.push('Waiting, look again ' + dayInWords(task.followUpOn, today))
  if (task.dueDate) list.push('Due ' + dayInWords(task.dueDate, today))
  if (task.estimate) list.push(duration(task.estimate))
  return list
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 64,
    paddingRight: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  chosen: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  noTick: { width: space.md },
  about: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 62 },
  words: { flex: 1, gap: 2, paddingVertical: space.sm },
  pressed: { opacity: 0.6 },
  title: { fontSize: 16, lineHeight: 21, fontWeight: '600', color: colors.ink },
  closed: { fontWeight: '400', textDecorationLine: 'line-through', color: colors.muted },
  meta: { fontSize: 13, lineHeight: 18, color: colors.muted },
  quadrant: { paddingHorizontal: space.sm, paddingVertical: 3, borderRadius: radius.sm, overflow: 'hidden', fontSize: 12, fontWeight: '700' },
})
