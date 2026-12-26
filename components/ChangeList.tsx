import { Pressable, StyleSheet, Text, View } from 'react-native'
import type { Results } from '../contracts.ts'
import { clockTime } from '../format.ts'
import { useStyles } from './internal/look.tsx'
import { digits, radius, space, type Colors } from '../theme.ts'
import { ChoiceBox } from './internal/ChoiceBox.tsx'
import { Note } from './internal/parts.tsx'
import { spacePresses } from './internal/keys.ts'

type Change = Results['listChanges'][number]

type Props = {
  changes: Change[]
  // The ids of the ones chosen to undo. Leave these out for a list only to read.
  chosen?: string[]
  onChoose?: (changeId: string) => void
}

// What was done lately, newest first. What was undone stays, with why.
export function ChangeList({ changes, chosen = [], onChoose }: Props) {
  const styles = useStyles(makeStyles)
  if (changes.length === 0) return <Note>Nothing has changed since the day began.</Note>
  return (
    <View style={styles.list}>
      {changes.map((change) => {
        if (!onChoose || change.undone) {
          return (
            <View key={change.id} style={styles.item}>
              {onChoose && <View style={styles.noBox} />}
              <About change={change} />
            </View>
          )
        }
        const isChosen = chosen.includes(change.id)
        return (
          <Pressable
            key={change.id}
            onPress={() => onChoose(change.id)}
            accessibilityRole="checkbox"
            accessibilityLabel={[change.label, change.about, clockTime(change.at)].filter(Boolean).join(', ')}
            aria-checked={isChosen}
            {...spacePresses(() => onChoose(change.id))}
            style={({ pressed }) => [styles.item, isChosen && styles.chosen, pressed && styles.pressed]}
          >
            <ChoiceBox chosen={isChosen} />
            <About change={change} />
          </Pressable>
        )
      })}
    </View>
  )
}

function About({ change }: { change: Change }) {
  const styles = useStyles(makeStyles)
  const { label, about, at, undone } = change
  return (
    <View style={styles.words}>
      <Text style={[styles.label, undone && styles.undone]}>{label}</Text>
      <Text style={[styles.note, digits]}>{[about, clockTime(at)].filter(Boolean).join(' · ')}</Text>
      {undone && <Text style={[styles.note, digits]}>{undoneNote(undone)}</Text>}
    </View>
  )
}

function undoneNote({ at, reason }: NonNullable<Change['undone']>) {
  if (reason === '') return 'Undone at ' + clockTime(at)
  return 'Undone at ' + clockTime(at) + ': ' + reason
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  list: { borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, overflow: 'hidden', backgroundColor: colors.surface },
  item: { flexDirection: 'row', alignItems: 'center', minHeight: 56, borderBottomWidth: 1, borderBottomColor: colors.line },
  // As wide as a box, so that all the words line up.
  noBox: { width: 44 },
  chosen: { backgroundColor: colors.accentSoft },
  pressed: { opacity: 0.6 },
  words: { flex: 1, gap: 2, paddingVertical: space.sm, paddingHorizontal: space.md },
  label: { fontSize: 15, lineHeight: 20, fontWeight: '600', color: colors.ink },
  undone: { fontWeight: '400', textDecorationLine: 'line-through', color: colors.muted },
  note: { fontSize: 13, lineHeight: 18, color: colors.muted },
})
