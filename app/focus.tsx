import { router } from 'expo-router'
import { useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { at, attempt, change, service, useClock, useWorkspace } from '../client.ts'
import { FinishCard } from '../components/FinishCard.tsx'
import { FocusPlayer } from '../components/FocusPlayer.tsx'
import { CloseIcon } from '../components/internal/Icons.tsx'
import { Scene } from '../components/internal/Scene.tsx'
import type { Results } from '../contracts.ts'
import { focus, radius, space } from '../theme.ts'

type Placed = Results['viewDay']['stack'][number]

// One thing at a time: whatever is running, or else the top of the stack.
export function Focus() {
  useWorkspace()
  useClock(250)
  const { top, bottom } = useSafeAreaInsets()
  const { stack } = service.viewDay(at())
  const { scene } = service.readPreferences({})
  const current = stack.find((item) => item.running) ?? stack[0]

  function close() {
    if (router.canGoBack()) router.back()
    else router.replace('/')
  }

  return (
    <View style={styles.screen}>
      <Scene scene={scene} />
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: top + space.lg, paddingBottom: bottom + space.xl }]}>
        <Pressable onPress={close} accessibilityRole="button" style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
          <CloseIcon size={18} color={focus.ink} />
          <Text style={styles.closeLabel}>Close</Text>
        </Pressable>
        <View style={styles.middle}>
          {current && <Working key={current.entry.id} item={current} next={stack.filter((item) => item !== current)} />}
          {!current && <Clear />}
        </View>
      </ScrollView>
    </View>
  )
}

export default Focus

function Working({ item, next }: { item: Placed; next: Placed[] }) {
  const [finishing, setFinishing] = useState(false)
  const [problem, setProblem] = useState('')
  const { entry, worked } = item

  function act(action: () => void) {
    setProblem(attempt(() => change(action)))
  }

  // A task asks how long it took first. Anything else is simply done.
  function finish(actual?: number) {
    act(() => service.finishEntry({ ...at(), entryId: entry.id, actual }))
  }

  function check() {
    if (entry.kind === 'task') setFinishing(true)
    else finish()
  }

  if (finishing) {
    return (
      <View style={styles.asking}>
        <FinishCard title={entry.title} counted={Math.round(worked / 60000)} onFinish={finish} onCancel={() => setFinishing(false)} />
      </View>
    )
  }
  return (
    <>
      <FocusPlayer
        item={item}
        next={next}
        onPlay={(entryId) => act(() => service.playEntry({ ...at(), entryId }))}
        onPause={() => act(() => service.pauseEntry(at()))}
        onResize={(minutes) => act(() => service.resizeEntry({ ...at(), entryId: entry.id, minutes }))}
        onFinish={check}
      />
      {problem !== '' && (
        <Text accessibilityLiveRegion="polite" style={styles.problem}>
          {problem}
        </Text>
      )}
    </>
  )
}

function Clear() {
  return (
    <View style={styles.clear}>
      <Text accessibilityRole="header" style={styles.clearTitle}>
        Your stack is clear.
      </Text>
      <Pressable
        onPress={() => router.replace('/review')}
        accessibilityRole="button"
        style={({ pressed }) => [styles.plan, pressed && styles.pressed]}
      >
        <Text style={styles.planLabel}>See what might go in today</Text>
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#263B36' },
  content: { flexGrow: 1, padding: space.lg },
  close: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space.sm,
    minHeight: 44,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    backgroundColor: focus.panel,
  },
  closeLabel: { fontSize: 15, fontWeight: '600', color: focus.ink },
  pressed: { opacity: 0.6 },
  middle: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: space.md, paddingVertical: space.lg },
  asking: { width: '100%', maxWidth: 460 },
  problem: { padding: space.md, borderRadius: radius.sm, overflow: 'hidden', fontSize: 14, color: focus.ink, backgroundColor: focus.panel },
  clear: { alignItems: 'center', gap: space.lg, padding: space.xl, borderRadius: radius.lg, backgroundColor: focus.panel },
  clearTitle: { fontSize: 22, fontWeight: '700', color: focus.ink },
  plan: { minHeight: 44, justifyContent: 'center', paddingHorizontal: space.lg, borderRadius: radius.sm, backgroundColor: focus.accent },
  planLabel: { fontSize: 15, fontWeight: '700', color: focus.onAccent },
})
