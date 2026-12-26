import type { ReactNode } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import type { Results } from '../contracts.ts'
import { clockTime, countdown, duration } from '../format.ts'
import { colors, digits, radius, space } from '../theme.ts'
import { DoneCircle } from './internal/DoneCircle.tsx'
import { BreakIcon, CloseIcon, DotsIcon } from './internal/Icons.tsx'
import { IconButton } from './internal/parts.tsx'
import { ProjectTag } from './internal/ProjectTag.tsx'

type Placed = Results['viewDay']['stack'][number]

type Props = {
  item: Placed
  open: boolean
  onToggle: () => void
  onFinish: () => void
  // What to show underneath while the row is open.
  children?: ReactNode
}

// One item in today's stack, with when it starts and ends if you work straight down.
export function StackRow({ item, open, onToggle, onFinish, children }: Props) {
  const { entry, project, running } = item
  return (
    <View style={[styles.row, running && styles.running]}>
      <View style={styles.line}>
        <DoneCircle label={'Finish ' + entry.title} done={false} onPress={onFinish} />
        {entry.kind === 'task' && <ProjectTag project={project} />}
        {entry.kind === 'break' && <BreakIcon size={22} color={colors.muted} />}
        <View style={styles.words}>
          <Text style={[styles.title, entry.kind === 'break' && styles.light]}>{entry.title}</Text>
          <Text style={[styles.meta, digits]}>{metaOf(item)}</Text>
        </View>
        <IconButton label={toggleLabel(entry.title, open)} onPress={onToggle}>
          {open && <CloseIcon size={20} color={colors.muted} />}
          {!open && <DotsIcon />}
        </IconButton>
      </View>
      {open && <View style={styles.menu}>{children}</View>}
    </View>
  )
}

function metaOf({ entry, running, worked, left, starts, ends }: Placed) {
  if (running && left === 0) return 'Time’s up'
  if (running) return countdown(left) + ' left'
  if (left === 0) return 'Its time has run out'
  let length = duration(entry.minutes)
  if (worked > 0) length = duration(Math.ceil(left / 60000)) + ' left'
  return length + ' · ' + clockTime(starts) + ' to ' + clockTime(ends)
}

function toggleLabel(title: string, open: boolean) {
  if (open) return 'Close options for ' + title
  return 'Options for ' + title
}

const styles = StyleSheet.create({
  row: { borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  running: { borderColor: colors.pine, backgroundColor: colors.pineSoft },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 64, paddingVertical: space.xs, paddingRight: space.xs },
  words: { flex: 1, gap: 2 },
  title: { fontSize: 16, lineHeight: 21, fontWeight: '600', color: colors.ink },
  light: { fontWeight: '400', color: colors.muted },
  meta: { fontSize: 13, lineHeight: 18, color: colors.muted },
  menu: { gap: space.lg, padding: space.lg, borderTopWidth: 1, borderTopColor: colors.line },
})
