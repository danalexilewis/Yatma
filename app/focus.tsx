import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { at, attempt, beginSound, change, service, useClock, useLook, useSoundState, useWorkspace } from '../client.ts'
import { FinishedNote } from '../components/FinishedNote.tsx'
import { FocusPlayer } from '../components/FocusPlayer.tsx'
import { SceneChooser } from '../components/SceneChooser.tsx'
import { SoundControls } from '../components/SoundControls.tsx'
import { CloseIcon, SilentIcon, SoundIcon } from '../components/internal/Icons.tsx'
import { Scene } from '../components/internal/Scene.tsx'
import type { Results } from '../contracts.ts'
import { counted } from '../format.ts'
import { LookOf, useColors, useStyles } from '../components/internal/look.tsx'
import type { Scene as SceneName } from '../schema.ts'
import { DESKTOP, radius, scenes, space, type Colors } from '../theme.ts'

type Placed = Results['viewDay']['stack'][number]

// One thing at a time: whatever is running, or else the top of the stack.
export function Focus() {
  const colors = useColors()
  const styles = useStyles(makeStyles)
  useWorkspace()
  useClock(250)
  const { top, bottom } = useSafeAreaInsets()
  const { stack } = service.viewDay(at())
  const { scene, muted } = service.readPreferences({})
  const { width } = useWindowDimensions()
  // On a wide screen the controls stand at the side, and the view has the rest.
  const wide = width >= DESKTOP
  const [choosing, setChoosing] = useState(false)
  const current = stack.find((item) => item.running) ?? stack[0]
  // The task finished last, until the note about it is closed.
  const [doneId, setDoneId] = useState('')

  useEffect(beginSound, [])

  function close() {
    if (router.canGoBack()) router.back()
    else router.replace('/')
  }

  return (
    <View style={styles.screen}>
      <Scene scene={scene} />
      <ScrollView style={wide && styles.beside} contentContainerStyle={[styles.content, { paddingTop: top + space.lg, paddingBottom: bottom + space.xl }]}>
        <View style={styles.top}>
          <Pressable onPress={close} accessibilityRole="button" style={({ pressed }) => [styles.pill, pressed && styles.pressed]}>
            <CloseIcon size={18} color={colors.focus.ink} />
            <Text style={styles.pillLabel}>Close</Text>
          </Pressable>
          {!wide && (
            <Pressable
              onPress={() => setChoosing(!choosing)}
              accessibilityRole="button"
              aria-expanded={choosing}
              style={({ pressed }) => [styles.pill, pressed && styles.pressed]}
            >
              {muted && <SilentIcon size={20} color={colors.focus.ink} />}
              {!muted && <SoundIcon size={20} color={colors.focus.ink} />}
              <Text style={styles.pillLabel}>View and sound</Text>
            </Pressable>
          )}
        </View>
        {!wide && choosing && <Surroundings />}
        <View style={styles.middle}>
          {doneId !== '' && <Done key={doneId} taskId={doneId} onClose={() => setDoneId('')} />}
          {current && (
            <Working key={current.entry.id} item={current} all={wide} next={stack.filter((item) => item !== current)} onDone={setDoneId} />
          )}
          {!current && <Clear />}
        </View>
      </ScrollView>
      {wide && (
        <View style={styles.corner}>
          <Surroundings />
        </View>
      )}
    </View>
  )
}

export default Focus

// What is behind Focus, and how it sounds.
function Surroundings() {
  const { accent } = useLook()
  const styles = useStyles(makeStyles)
  const state = useSoundState()
  const { scene, volume, muted } = service.readPreferences({})

  function choose(next: SceneName) {
    change(() => service.updatePreferences({ ...at(), scene: next }))
  }

  function set(changes: { volume?: number; muted?: boolean }) {
    change(() => service.setSound({ ...at(), ...changes }))
  }

  return (
    <LookOf mode="dark" accent={accent}>
      <View style={styles.surroundings}>
        <SceneChooser value={scene} onChange={choose} />
        <SoundControls scene={scene} volume={volume} muted={muted} state={state} onChange={set} onStart={beginSound} />
      </View>
    </LookOf>
  )
}

type WorkingProps = { item: Placed; next: Placed[]; all: boolean; onDone: (taskId: string) => void }

function Working({ item, next, all, onDone }: WorkingProps) {
  const styles = useStyles(makeStyles)
  const [problem, setProblem] = useState('')
  const { entry, worked } = item

  function act(action: () => void) {
    const why = attempt(() => change(action))
    setProblem(why)
    return why === ''
  }

  // Finished at a press, with the clock's time. The note that follows can change it.
  function finish() {
    const done = act(() => service.finishEntry({ ...at(), entryId: entry.id, actual: entry.taskId ? counted(worked) : undefined }))
    if (done && entry.taskId) onDone(entry.taskId)
  }

  return (
    <>
      <FocusPlayer
        item={item}
        next={next}
        all={all}
        onPlay={(entryId) => act(() => service.playEntry({ ...at(), entryId }))}
        onPause={() => act(() => service.pauseEntry(at()))}
        onResize={(minutes) => act(() => service.resizeEntry({ ...at(), entryId: entry.id, minutes }))}
        onFinish={finish}
        onTick={(place, done) => act(() => service.tickStep({ ...at(), taskId: entry.taskId!, place, done }))}
      />
      {problem !== '' && (
        <Text accessibilityLiveRegion="polite" style={styles.problem}>
          {problem}
        </Text>
      )}
    </>
  )
}

function Done({ taskId, onClose }: { taskId: string; onClose: () => void }) {
  const styles = useStyles(makeStyles)
  const { task } = service.viewTask({ ...at(), taskId })
  // Undo may have opened it again.
  if (task.status !== 'done') return null
  return (
    <View style={styles.asking}>
      <FinishedNote
        title={task.title}
        took={task.actual}
        onTook={(minutes) => attempt(() => change(() => service.reportTime({ ...at(), taskId, minutes })))}
        onClose={onClose}
      />
    </View>
  )
}

function Clear() {
  const styles = useStyles(makeStyles)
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

const makeStyles = (colors: Colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: scenes[0].near },
  content: { flexGrow: 1, padding: space.lg },
  beside: { maxWidth: 480 },
  corner: { position: 'absolute', right: space.lg, bottom: space.lg, width: 420 },
  top: { flexDirection: 'row', justifyContent: 'space-between', gap: space.sm },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 44,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.focus.panel,
  },
  pillLabel: { fontSize: 15, fontWeight: '600', color: colors.focus.ink },
  pressed: { opacity: 0.6 },
  surroundings: {
    gap: space.sm,
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    marginTop: space.md,
    padding: space.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.focus.line,
    backgroundColor: colors.focus.panel,
  },
  middle: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: space.md, paddingVertical: space.lg },
  asking: { width: '100%', maxWidth: 460 },
  problem: { padding: space.md, borderRadius: radius.sm, overflow: 'hidden', fontSize: 14, color: colors.focus.ink, backgroundColor: colors.focus.panel },
  clear: { alignItems: 'center', gap: space.lg, padding: space.xl, borderRadius: radius.lg, backgroundColor: colors.focus.panel },
  clearTitle: { fontSize: 22, fontWeight: '700', color: colors.focus.ink },
  plan: { minHeight: 44, justifyContent: 'center', paddingHorizontal: space.lg, borderRadius: radius.sm, backgroundColor: colors.focus.accent },
  planLabel: { fontSize: 15, fontWeight: '700', color: colors.focus.onAccent },
})
