import { Pressable, StyleSheet, Text, View } from 'react-native'
import type { Scene as SceneName } from '../schema.ts'
import { useStyles } from './internal/look.tsx'
import { radius, scenes, space, type Colors } from '../theme.ts'
import { Scene } from './internal/Scene.tsx'
import { spacePresses } from './internal/keys.ts'

// The four views Focus can have behind it.
export function SceneChooser({ value, onChange }: { value: SceneName; onChange: (scene: SceneName) => void }) {
  const styles = useStyles(makeStyles)
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Behind Focus" style={styles.row}>
      {scenes.map(({ scene, label }) => {
        const chosen = scene === value
        return (
          <Pressable
            key={scene}
            onPress={() => onChange(scene)}
            accessibilityRole="radio"
            aria-checked={chosen}
            {...spacePresses(() => onChange(scene))}
            style={[styles.choice, chosen && styles.chosen]}
          >
            <View style={styles.view}>
              <Scene scene={scene} />
            </View>
            <Text style={[styles.label, chosen && styles.chosenLabel]}>{label}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  row: { flexDirection: 'row', gap: space.sm },
  choice: { flex: 1, gap: space.xs, padding: space.xs, borderRadius: radius.md, borderWidth: 2, borderColor: 'transparent' },
  chosen: { borderColor: colors.accent },
  view: { height: 108, borderRadius: radius.sm, overflow: 'hidden' },
  label: { fontSize: 13, lineHeight: 20, textAlign: 'center', color: colors.muted },
  chosenLabel: { fontWeight: '700', color: colors.accent },
})
