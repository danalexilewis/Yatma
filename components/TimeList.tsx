import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import type { Results } from '../contracts.ts'
import { clockTime, dayOf, dayLabel, duration, spent } from '../format.ts'
import { useStyles } from './internal/look.tsx'
import { digits, space, type Colors } from '../theme.ts'
import { Button, Field, Note, Problem } from './internal/parts.tsx'

type Stretch = Results['listTime'][number]

type Props = {
  stretches: Stretch[]
  today: string
  // Says how long a stretch really was, or goes back to the clock with null. Returns why not.
  onCorrect: (intervalId: string, minutes: number | null) => string
  // For a finished task: how long it took, if somebody said.
  took?: number | null
  onTook?: (minutes: number | null) => string
}

// The time spent on something, one stretch at a time, each of which can be corrected.
export function TimeList({ stretches, today, onCorrect, took, onTook }: Props) {
  const styles = useStyles(makeStyles)
  const [editing, setEditing] = useState('')

  function save(run: () => string) {
    const why = run()
    if (why === '') setEditing('')
    return why
  }

  return (
    <View style={styles.list}>
      {stretches.map(({ interval, lasted }) => (
        <View key={interval.id} style={styles.item}>
          <View style={styles.line}>
            <View style={styles.words}>
              <Text style={[styles.time, digits]}>{spent(lasted)}</Text>
              <Text style={[styles.note, digits]}>{whenOf({ interval, lasted }, today)}</Text>
            </View>
            {interval.ended !== null && editing !== interval.id && (
              <Button label="Correct" onPress={() => setEditing(interval.id)} />
            )}
          </View>
          {editing === interval.id && (
            <Minutes
              label="How many minutes was it?"
              start={Math.round(lasted / 60000)}
              least={0}
              clear="Use the clock’s time"
              canClear={interval.corrected !== null}
              onSave={(minutes) => save(() => onCorrect(interval.id, minutes))}
              onClose={() => setEditing('')}
            />
          )}
        </View>
      ))}
      {onTook && (
        <View style={styles.item}>
          <View style={styles.line}>
            <View style={styles.words}>
              <Text style={[styles.time, digits]}>{tookLabel(took)}</Text>
              <Text style={styles.note}>How long you say it took</Text>
            </View>
            {editing !== 'took' && <Button label={tookAction(took)} onPress={() => setEditing('took')} />}
          </View>
          {editing === 'took' && (
            <Minutes
              label="How many minutes did it take?"
              start={took ?? totalOf(stretches)}
              least={1}
              clear="Leave it out"
              canClear={Boolean(took)}
              onSave={(minutes) => save(() => onTook(minutes))}
              onClose={() => setEditing('')}
            />
          )}
        </View>
      )}
      {stretches.length === 0 && !onTook && <Note>The clock hasn’t run for this yet.</Note>}
    </View>
  )
}

type MinutesProps = {
  label: string
  start: number
  least: number
  // What it says to have no answer.
  clear: string
  canClear: boolean
  onSave: (minutes: number | null) => string
  onClose: () => void
}

function Minutes({ label, start, least, clear, canClear, onSave, onClose }: MinutesProps) {
  const styles = useStyles(makeStyles)
  const [text, setText] = useState(String(Math.max(least, start)))
  const [problem, setProblem] = useState('')

  function save() {
    const minutes = Number(text.trim())
    if (!/^\d+$/.test(text.trim()) || minutes < least || minutes > 1440) {
      setProblem('Write whole minutes, from ' + least + ' to 1440.')
      return
    }
    setProblem(onSave(minutes))
  }

  return (
    <View style={styles.form}>
      <Field label={label} value={text} onChangeText={setText} keyboardType="number-pad" inputMode="numeric" maxLength={4} onSubmitEditing={save} />
      <Problem message={problem} />
      <View style={styles.row}>
        <Button label="Save time" kind="main" onPress={save} />
        {canClear && <Button label={clear} onPress={() => setProblem(onSave(null))} />}
        <Button label="Close" kind="quiet" onPress={onClose} />
      </View>
    </View>
  )
}

function whenOf({ interval }: Stretch, today: string) {
  const text = dayLabel(dayOf(interval.started), today) + ', ' + clockTime(interval.started)
  if (interval.ended === null) return text + ' to now. Pause to correct it.'
  const counted = text + ' to ' + clockTime(interval.ended)
  if (interval.corrected === null) return counted
  return counted + ' · Corrected, the clock said ' + spent(interval.ended - interval.started)
}

function totalOf(stretches: Stretch[]) {
  let total = 0
  for (const { lasted } of stretches) total += lasted
  return Math.round(total / 60000)
}

function tookLabel(took?: number | null) {
  if (took) return duration(took)
  return 'No time given'
}

function tookAction(took?: number | null) {
  if (took) return 'Correct'
  return 'Add a time'
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  list: { gap: space.xs },
  item: { gap: space.md, paddingVertical: space.sm, borderBottomWidth: 1, borderBottomColor: colors.line },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 44 },
  words: { flex: 1, gap: 2 },
  time: { fontSize: 16, lineHeight: 21, fontWeight: '600', color: colors.ink },
  note: { fontSize: 13, lineHeight: 18, color: colors.muted },
  form: { gap: space.md, paddingBottom: space.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
})
