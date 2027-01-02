import type { ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import type { Results } from '../contracts.ts'
import { countdown, duration, spent } from '../format.ts'
import { useColors, useStyles } from './internal/look.tsx'
import { digits, radius, space, type Colors } from '../theme.ts'
import { CheckIcon, MinusIcon, PauseIcon, PlayIcon, PlusIcon } from './internal/Icons.tsx'
import { spacePresses } from './internal/keys.ts'

type Placed = Results['viewDay']['stack'][number]

type Props = {
  item: Placed
  next: Placed[]
  // Whether there is room to list everything that comes next.
  all?: boolean
  onPlay: (entryId: string) => void
  onPause: () => void
  onResize: (minutes: number) => void
  onFinish: () => void
  // Ticks or unticks a step of the task.
  onTick: (place: number, done: boolean) => void
}

// How many coming items to list on a phone.
const SHOWN = 3

// One item, its clock and four buttons: less time, play or pause, more time, and finish.
export function FocusPlayer({ item, next, all = false, onPlay, onPause, onResize, onFinish, onTick }: Props) {
  const colors = useColors()
  const styles = useStyles(makeStyles)
  const { entry, task, project, running, left, worked } = item
  const steps = task?.todos ?? []
  let shown = SHOWN
  if (all) shown = next.length
  const share = 1 - left / (entry.minutes * 60000)
  return (
    <View style={styles.panel}>
      <Text accessibilityRole="timer" style={[styles.clock, digits]}>
        {countdown(left)}
      </Text>
      <Text style={styles.title}>{entry.title}</Text>
      <Text style={styles.meta}>{under(item, project?.title)}</Text>

      <View style={styles.track}>
        <View style={[styles.fill, { width: `${share * 100}%` }]} />
      </View>
      <View style={styles.ends}>
        <Text style={[styles.meta, digits]}>{spent(worked)} worked</Text>
        <Text style={[styles.meta, digits]}>{duration(entry.minutes)} given</Text>
      </View>

      <View style={styles.buttons}>
        <Round label="Five minutes less" disabled={entry.minutes <= 5} onPress={() => onResize(entry.minutes - 5)}>
          <MinusIcon color={colors.focus.ink} />
        </Round>
        {running && (
          <Round label="Pause" main onPress={onPause}>
            <PauseIcon size={32} color={colors.focus.onAccent} />
          </Round>
        )}
        {!running && (
          <Round label="Start" main onPress={() => onPlay(entry.id)}>
            <PlayIcon size={32} color={colors.focus.onAccent} />
          </Round>
        )}
        <Round label="Five minutes more" disabled={entry.minutes >= 480} onPress={() => onResize(entry.minutes + 5)}>
          <PlusIcon color={colors.focus.ink} />
        </Round>
        <Round label="Finish" onPress={onFinish}>
          <CheckIcon color={colors.focus.ink} />
        </Round>
      </View>

      {steps.length > 0 && (
        <View style={styles.steps}>
          <Text style={styles.meta}>{stepsTitle(steps)}</Text>
          {steps.map((step, place) => (
            <Pressable
              key={place}
              onPress={() => onTick(place, !step.done)}
              accessibilityRole="checkbox"
              accessibilityLabel={step.text}
              aria-checked={step.done}
              {...spacePresses(() => onTick(place, !step.done))}
              style={({ pressed }) => [styles.step, pressed && styles.pressed]}
            >
              <View style={[styles.box, step.done && styles.ticked]}>
                {step.done && <CheckIcon size={16} color={colors.focus.onAccent} />}
              </View>
              <Text style={[styles.stepText, step.done && styles.struck]}>{step.text}</Text>
            </Pressable>
          ))}
        </View>
      )}

      <View style={styles.next}>
        <Text style={styles.meta}>{nextTitle(next.length, shown)}</Text>
        {next.slice(0, shown).map((other) => (
          <Pressable
            key={other.entry.id}
            onPress={() => onPlay(other.entry.id)}
            accessibilityRole="button"
            accessibilityLabel={'Start ' + other.entry.title + ' now'}
            style={({ pressed }) => [styles.nextRow, pressed && styles.pressed]}
          >
            <Text numberOfLines={1} style={styles.nextTitle}>
              {other.entry.title}
            </Text>
            <Text style={[styles.meta, digits]}>{duration(other.entry.minutes)}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  )
}

function under({ entry, running, left, worked }: Placed, project?: string) {
  if (left === 0) return 'Time’s up. Finish it, or give it more.'
  if (!running && worked > 0) return 'Paused'
  if (project) return project
  if (entry.kind === 'break') return 'Step away for a bit'
  if (running) return 'Under way'
  return 'Ready when you are'
}

function stepsTitle(steps: { done: boolean }[]) {
  return steps.filter((step) => step.done).length + ' of ' + steps.length + ' steps done'
}

function nextTitle(count: number, shown: number) {
  if (count === 0) return 'Nothing after this'
  if (count > shown) return 'Next, and ' + (count - shown) + ' more after these'
  return 'Next'
}

type RoundProps = { label: string; onPress: () => void; children: ReactNode; main?: boolean; disabled?: boolean }

function Round({ label, onPress, children, main = false, disabled = false }: RoundProps) {
  const styles = useStyles(makeStyles)
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      aria-disabled={disabled}
      style={({ pressed }) => [styles.round, main && styles.main, disabled && styles.disabled, pressed && styles.pressed]}
    >
      {children}
    </Pressable>
  )
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  panel: {
    width: '100%',
    maxWidth: 460,
    gap: space.sm,
    padding: space.xl,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.focus.line,
    backgroundColor: colors.focus.panel,
  },
  clock: { fontSize: 68, lineHeight: 78, fontWeight: '700', letterSpacing: -2, textAlign: 'center', color: colors.focus.ink },
  // Room for two lines, so the buttons stay put from one item to the next.
  title: { minHeight: 52, fontSize: 20, lineHeight: 26, fontWeight: '600', textAlign: 'center', color: colors.focus.ink },
  meta: { fontSize: 14, lineHeight: 20, textAlign: 'center', color: colors.focus.muted },
  track: { height: 6, marginTop: space.md, borderRadius: radius.pill, overflow: 'hidden', backgroundColor: colors.focus.line },
  fill: { height: 6, borderRadius: radius.pill, backgroundColor: colors.focus.accent },
  ends: { flexDirection: 'row', justifyContent: 'space-between' },
  buttons: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.lg, marginVertical: space.md },
  round: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 24 },
  main: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.focus.accent },
  disabled: { opacity: 0.35 },
  pressed: { opacity: 0.6 },
  steps: { paddingTop: space.md, borderTopWidth: 1, borderTopColor: colors.focus.line },
  step: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 44 },
  box: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 2, borderColor: colors.focus.muted },
  ticked: { borderColor: colors.focus.accent, backgroundColor: colors.focus.accent },
  stepText: { flex: 1, fontSize: 15, lineHeight: 20, color: colors.focus.ink },
  struck: { textDecorationLine: 'line-through', color: colors.focus.muted },
  // Room for three coming items, for the same reason.
  next: { minHeight: 176, paddingTop: space.md, borderTopWidth: 1, borderTopColor: colors.focus.line },
  nextRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 44 },
  nextTitle: { flex: 1, fontSize: 15, lineHeight: 20, color: colors.focus.ink },
})
