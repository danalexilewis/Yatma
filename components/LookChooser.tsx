import { Pressable, StyleSheet, Text, View } from 'react-native'
import type { Look } from '../look.ts'
import { accents, radius, space, type Colors } from '../theme.ts'
import { CheckIcon } from './internal/Icons.tsx'
import { spacePresses } from './internal/keys.ts'
import { useColors, useStyles } from './internal/look.tsx'
import { Chips } from './internal/parts.tsx'

const modes: { value: Look['mode']; label: string }[] = [
  { value: 'system', label: 'Same as the device' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

// Light or dark, and the colour of everything you can act on. The screen around it is the preview.
export function LookChooser({ look, onChange }: { look: Look; onChange: (changes: Partial<Look>) => void }) {
  const colors = useColors()
  const styles = useStyles(makeStyles)
  return (
    <View style={styles.all}>
      <Chips label="Light or dark" options={modes} value={look.mode} onChange={(mode) => onChange({ mode })} />
      <View style={styles.colours}>
        <Text style={styles.label}>Colour</Text>
        <View accessibilityRole="radiogroup" accessibilityLabel="Colour" style={styles.row}>
          {accents.map((choice) => {
            const { accent, label } = choice
            const chosen = accent === look.accent
            return (
              <Pressable
                key={accent}
                onPress={() => onChange({ accent })}
                accessibilityRole="radio"
                accessibilityLabel={label}
                aria-checked={chosen}
                {...spacePresses(() => onChange({ accent }))}
                style={[styles.choice, chosen && styles.chosen]}
              >
                <View style={[styles.dot, { backgroundColor: choice[colors.mode] }]}>
                  {chosen && <CheckIcon size={18} color={colors.onAccent} />}
                </View>
                <Text style={[styles.name, chosen && styles.chosenName]}>{label}</Text>
              </Pressable>
            )
          })}
        </View>
      </View>
    </View>
  )
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  all: { gap: space.xl },
  colours: { gap: space.sm },
  label: { fontSize: 15, fontWeight: '600', color: colors.ink },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    width: 118,
    minHeight: 48,
    paddingHorizontal: space.sm,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  chosen: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  dot: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center', borderRadius: 14 },
  name: { fontSize: 14, fontWeight: '500', color: colors.muted },
  chosenName: { fontWeight: '700', color: colors.accent },
})
