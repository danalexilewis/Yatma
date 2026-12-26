import { Pressable, StyleSheet, Text, View } from 'react-native'
import type { Results } from '../contracts.ts'
import { dayLabel } from '../format.ts'
import { colors, radius, space } from '../theme.ts'
import { ArrowIcon } from './internal/Icons.tsx'
import { ProjectTag } from './internal/ProjectTag.tsx'

type Row = Results['listProjects'][number]

// A project, how it's getting on, and how many of its tasks are done.
export function ProjectCard({ row, today, onOpen }: { row: Row; today: string; onOpen: () => void }) {
  const { project, health, open, done } = row
  const total = open + done
  let share = 0
  if (total > 0) share = done / total
  return (
    <Pressable onPress={onOpen} accessibilityRole="link" style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      <ProjectTag project={project} />
      <View style={styles.words}>
        <Text style={styles.title}>{project.title}</Text>
        <Text style={styles.meta}>
          <Text style={[styles.health, health === 'Needs attention' && styles.late]}>{health}</Text>
          {project.targetDate && ' · ' + dayLabel(project.targetDate, today)}
        </Text>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${share * 100}%`, backgroundColor: project.color }]} />
        </View>
        <Text style={styles.meta}>{progress(done, total)}</Text>
      </View>
      <ArrowIcon size={20} color={colors.muted} />
    </Pressable>
  )
}

function progress(done: number, total: number) {
  if (total === 0) return 'Add its first task'
  return done + ' of ' + total + ' done'
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  pressed: { opacity: 0.6 },
  words: { flex: 1, gap: space.xs },
  title: { fontSize: 17, lineHeight: 22, fontWeight: '700', color: colors.ink },
  meta: { fontSize: 13, lineHeight: 18, color: colors.muted },
  health: { fontWeight: '600', color: colors.ink },
  late: { color: colors.danger },
  track: { height: 6, marginVertical: 2, borderRadius: radius.pill, overflow: 'hidden', backgroundColor: colors.wash },
  fill: { height: 6 },
})
