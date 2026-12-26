import { StyleSheet, Text, View } from 'react-native'
import type { Project } from '../../schema.ts'
import { colors, radius } from '../../theme.ts'

// A project's initials on its own colour. A task without a project gets an empty outline.
export function ProjectTag({ project }: { project: Project | null }) {
  if (!project) return <View style={[styles.tag, styles.empty]} />
  return (
    <View accessible={false} style={[styles.tag, { backgroundColor: project.color }]}>
      <Text style={styles.letters}>{initials(project.title)}</Text>
    </View>
  )
}

function initials(title: string) {
  const words = title.split(/\s+/).filter(Boolean)
  return words
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join('')
}

const styles = StyleSheet.create({
  tag: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm },
  empty: { borderWidth: 1, borderColor: colors.line },
  letters: { fontSize: 11, fontWeight: '700', color: '#FFFFFF' },
})
