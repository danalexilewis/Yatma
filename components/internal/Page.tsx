import type { ReactNode } from 'react'
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { at, attempt, change, service, useWorkspace } from '../../client.ts'
import { colors, COLUMN, space } from '../../theme.ts'
import { UndoIcon } from './Icons.tsx'
import { IconButton } from './parts.tsx'

// The scrolling body of a screen, no wider than one column.
export function Page({ children }: { children: ReactNode }) {
  return (
    <ScrollView style={[styles.page, steady]} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.column}>{children}</View>
    </ScrollView>
  )
}

// The top of a tab: its name, a line about it, and Undo, which is always in the same place.
export function TabHeader({ title, note }: { title: string; note: string }) {
  useWorkspace()
  const { top } = useSafeAreaInsets()
  const last = service.readLastChange({})
  let label = 'Nothing to undo'
  if (last) label = 'Undo: ' + last.label

  function undo() {
    if (last) attempt(() => change(() => service.undoChange({ ...at(), changeId: last.id })))
  }

  return (
    <View style={[styles.band, steady]}>
      <View style={[styles.header, { paddingTop: top + space.md }]}>
        <View style={styles.titles}>
          <Text style={styles.note} numberOfLines={1}>
            {note}
          </Text>
          <Text accessibilityRole="header" style={styles.title}>
            {title}
          </Text>
        </View>
        <IconButton label={label} disabled={!last} onPress={undo}>
          <UndoIcon />
        </IconButton>
      </View>
    </View>
  )
}

// In a browser, a long page has a scrollbar and a short one doesn't. Keeping its space free on
// both stops the column from moving sideways when you change tab, and lines it up with the header.
const steady = Platform.select({ web: { scrollbarGutter: 'stable both-edges' } as object })

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas },
  content: { flexGrow: 1, alignItems: 'center' },
  column: { flexGrow: 1, width: '100%', maxWidth: COLUMN, padding: space.lg, paddingBottom: space.xxl, gap: space.xl },
  band: { overflow: 'hidden' },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    width: '100%',
    maxWidth: COLUMN,
    alignSelf: 'center',
    paddingHorizontal: space.lg,
    paddingBottom: space.sm,
  },
  titles: { flex: 1 },
  note: { fontSize: 14, lineHeight: 20, color: colors.muted },
  title: { fontSize: 30, lineHeight: 36, fontWeight: '700', letterSpacing: -0.6, color: colors.ink },
})
