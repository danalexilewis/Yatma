import { Pressable, StyleSheet, Text, View } from 'react-native'
import type { Results } from '../contracts.ts'
import { duration } from '../format.ts'
import { colors, radius, space } from '../theme.ts'
import { PlusIcon } from './internal/Icons.tsx'
import { IconButton } from './internal/parts.tsx'
import { ProjectTag } from './internal/ProjectTag.tsx'

type Suggestion = Results['listSuggestions'][number]

const reasons: Record<Suggestion['why'], string> = {
  reply: 'A reply came',
  followUp: 'Time to follow up',
  returned: 'You took it off today',
  carryover: 'Left over from the last few days',
  priority: 'Important, with no day yet',
}

type Props = { suggestion: Suggestion; onAdd: () => void; onOpen: () => void }

// A task that might belong in today, and why.
export function SuggestionCard({ suggestion, onAdd, onOpen }: Props) {
  const { task, project, why } = suggestion
  let reason = reasons[why]
  if (task.estimate) reason += ' · ' + duration(task.estimate)
  return (
    <View style={styles.card}>
      <ProjectTag project={project} />
      <Pressable onPress={onOpen} accessibilityRole="link" style={({ pressed }) => [styles.words, pressed && styles.pressed]}>
        <Text style={styles.title}>{task.title}</Text>
        <Text style={styles.why}>{reason}</Text>
      </Pressable>
      <IconButton label={'Add ' + task.title + ' to today'} filled onPress={onAdd}>
        <PlusIcon size={20} />
      </IconButton>
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 64,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  words: { flex: 1, gap: 2, minHeight: 44, justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  title: { fontSize: 16, lineHeight: 21, fontWeight: '600', color: colors.ink },
  why: { fontSize: 13, lineHeight: 18, color: colors.muted },
})
