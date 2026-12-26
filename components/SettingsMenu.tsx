import { Pressable, StyleSheet, Text, View } from 'react-native'
import { settingsSections, type SettingsSection } from '../places.ts'
import { radius, space, type Colors } from '../theme.ts'
import { enterPresses } from './internal/keys.ts'
import { useStyles } from './internal/look.tsx'
import { Chips } from './internal/parts.tsx'

type Props = {
  section: SettingsSection
  // Whether there is room for a list at the side.
  wide: boolean
  onChange: (section: SettingsSection) => void
}

// The parts of the settings: a list at the side, or a row of choices on a phone.
export function SettingsMenu({ section, wide, onChange }: Props) {
  const styles = useStyles(makeStyles)
  if (!wide) {
    const options = settingsSections.map(({ id, title }) => ({ value: id, label: title }))
    return <Chips label="Part of the settings" bare options={options} value={section} onChange={onChange} />
  }
  return (
    <View role="navigation" accessibilityLabel="Settings" style={styles.list}>
      {settingsSections.map(({ id, title, about }) => {
        const here = id === section
        return (
          <Pressable
            key={id}
            onPress={() => onChange(id)}
            accessibilityRole="link"
            {...enterPresses(() => onChange(id))}
            {...currentPage(here)}
            style={({ pressed }) => [styles.entry, here && styles.here, pressed && styles.pressed]}
          >
            <Text style={[styles.title, here && styles.hereTitle]}>{title}</Text>
            <Text style={styles.about}>{about}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

function currentPage(here: boolean): object {
  if (!here) return {}
  return { 'aria-current': 'page' }
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  list: { gap: space.xs },
  entry: { gap: 2, minHeight: 64, justifyContent: 'center', paddingHorizontal: space.md, paddingVertical: space.sm, borderRadius: radius.sm },
  here: { backgroundColor: colors.accentSoft },
  pressed: { opacity: 0.6 },
  title: { fontSize: 15, lineHeight: 20, fontWeight: '600', color: colors.ink },
  hereTitle: { fontWeight: '700', color: colors.accent },
  about: { fontSize: 13, lineHeight: 18, color: colors.muted },
})
