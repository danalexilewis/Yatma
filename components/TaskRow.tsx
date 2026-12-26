import { Pressable, StyleSheet, Text, View } from 'react-native'
import type { Results } from '../contracts.ts'
import { dayInWords, dayLabel, duration } from '../format.ts'
import { colors, quadrantStyle, radius, space } from '../theme.ts'
import { DoneCircle } from './internal/DoneCircle.tsx'

type Row = Results['listTasks'][number]

type Props = { row: Row; today: string; onOpen: () => void; onTick: () => void }

// One task in a list. Tick it to finish it, or to open it again. Choose its name for the rest.
export function TaskRow({ row, today, onOpen, onTick }: Props) {
  const { task, project } = row
  const closed = task.status === 'done' || task.status === 'cancelled'
  let tick = 'Finish ' + task.title
  if (closed) tick = 'Open ' + task.title + ' again'
  return (
    <View style={styles.row}>
      <DoneCircle label={tick} done={task.status === 'done'} onPress={onTick} />
      <Pressable onPress={onOpen} accessibilityRole="link" style={({ pressed }) => [styles.words, pressed && styles.pressed]}>
        <Text style={[styles.title, closed && styles.closed]}>{task.title}</Text>
        <Text style={styles.meta}>
          {project && <Text style={{ color: project.color, fontWeight: '600' }}>{project.title} · </Text>}
          {details(row, today).join(' · ')}
        </Text>
      </Pressable>
      {task.quadrant && (
        <Text style={[styles.quadrant, { color: quadrantStyle[task.quadrant].color, backgroundColor: quadrantStyle[task.quadrant].wash }]}>
          {quadrantStyle[task.quadrant].label}
        </Text>
      )}
    </View>
  )
}

function details({ task, inToday }: Row, today: string) {
  const list = [task.code]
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

const styles = StyleSheet.create({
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
  words: { flex: 1, gap: 2, justifyContent: 'center', minHeight: 62, paddingVertical: space.sm, paddingHorizontal: space.xs },
  pressed: { opacity: 0.6 },
  title: { fontSize: 16, lineHeight: 21, fontWeight: '600', color: colors.ink },
  closed: { fontWeight: '400', textDecorationLine: 'line-through', color: colors.muted },
  meta: { fontSize: 13, lineHeight: 18, color: colors.muted },
  quadrant: { paddingHorizontal: space.sm, paddingVertical: 3, borderRadius: radius.sm, overflow: 'hidden', fontSize: 12, fontWeight: '700' },
})
