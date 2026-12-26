import { useEffect, useState, type ReactNode, type Ref } from 'react'
import { Platform, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { at, attempt, change, saveTrouble, service, useWorkspace } from '../../client.ts'
import { useStyles } from './look.tsx'
import { COLUMN, space, type Colors } from '../../theme.ts'
import { UndoIcon } from './Icons.tsx'
import { IconButton, Problem } from './parts.tsx'

type PageProps = {
  children: ReactNode
  // Stays at the foot of the screen while the rest scrolls.
  footer?: ReactNode
  // The rest is for dragging. See Drag.tsx.
  scroller?: Ref<ScrollViewInstance>
  still?: boolean
  onScroll?: (y: number) => void
  onLength?: (height: number) => void
}

// The scrolling body of a screen, no wider than one column.
export function Page({ children, footer, scroller, still = false, onScroll, onLength }: PageProps) {
  const styles = useStyles(makeStyles)
  useWorkspace()
  return (
    <>
      <ScrollView
        ref={scroller}
        // A browser would hide the scrollbar as well, and it doesn't need this.
        scrollEnabled={!still || Platform.OS === 'web'}
        onScroll={(event) => onScroll?.(event.nativeEvent.contentOffset.y)}
        scrollEventThrottle={16}
        onContentSizeChange={(_, height) => onLength?.(height)}
        style={[styles.page, steady]}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.column}>
          <Problem message={saveTrouble()} />
          {children}
        </View>
      </ScrollView>
      {footer && (
        <View style={styles.footer}>
          <View style={styles.footerColumn}>{footer}</View>
        </View>
      )}
    </>
  )
}

// The top of a tab: its name, a line about it, and Undo, which is always in the same place.
export function TabHeader({ title, note }: { title: string; note: string }) {
  const styles = useStyles(makeStyles)
  useWorkspace()
  const { top } = useSafeAreaInsets()
  const last = service.readLastChange({})
  const [result, setResult] = useState('')
  let label = 'Nothing to undo'
  if (last) label = 'Undo: ' + last.label
  if (last && last.about !== '') label += ', ' + last.about

  // What undo did takes the place of the note for a while, so nothing on the page moves.
  useEffect(() => {
    if (result === '') return
    const timer = setTimeout(() => setResult(''), 6000)
    return () => clearTimeout(timer)
  }, [result])

  function undo() {
    if (!last) return
    let kept: string[] = []
    const why = attempt(() => {
      kept = change(() => service.undoChanges({ ...at(), changeIds: [last.id] })).kept
    })
    if (why !== '') setResult(why)
    else if (kept.length > 0) setResult('Undone, but kept what changed later: ' + kept.join(', '))
    else setResult('Undone: ' + last.label.toLowerCase())
  }

  return (
    <View style={[styles.band, steady]}>
      <View style={[styles.header, { paddingTop: top + space.md }]}>
        <View style={styles.titles}>
          <Text accessibilityLiveRegion="polite" style={styles.note} numberOfLines={1}>
            {result || note}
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

const makeStyles = (colors: Colors) => StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas },
  content: { flexGrow: 1, alignItems: 'center' },
  column: { flexGrow: 1, width: '100%', maxWidth: COLUMN, padding: space.lg, paddingBottom: space.xxl, gap: space.xl },
  footer: { alignItems: 'center', borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.surface },
  footerColumn: { width: '100%', maxWidth: COLUMN, paddingHorizontal: space.lg, paddingVertical: space.md },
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
