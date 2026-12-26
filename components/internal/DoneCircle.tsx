import { Pressable, StyleSheet, View } from 'react-native'
import { useColors, useStyles } from './look.tsx'
import { type Colors } from '../../theme.ts'
import { CheckIcon } from './Icons.tsx'
import { spacePresses } from './keys.ts'

// The round box you tick to finish something. Its touch area is larger than the circle.
export function DoneCircle({ label, done, onPress }: { label: string; done: boolean; onPress: () => void }) {
  const colors = useColors()
  const styles = useStyles(makeStyles)
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      aria-checked={done}
      {...spacePresses(onPress)}
      style={({ pressed }) => [styles.touch, pressed && styles.pressed]}
    >
      <View style={[styles.circle, done && styles.done]}>{done && <CheckIcon size={16} color={colors.onAccent} />}</View>
    </Pressable>
  )
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  touch: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  circle: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  done: { borderColor: colors.accent, backgroundColor: colors.accent },
})
