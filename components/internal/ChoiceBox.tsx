import { StyleSheet, View } from 'react-native'
import { useColors, useStyles } from './look.tsx'
import { radius, type Colors } from '../../theme.ts'
import { CheckIcon } from './Icons.tsx'

// The square box of something you can choose among several. Its row is what you press.
export function ChoiceBox({ chosen }: { chosen: boolean }) {
  const colors = useColors()
  const styles = useStyles(makeStyles)
  return (
    <View style={styles.space}>
      <View style={[styles.box, chosen && styles.chosen]}>{chosen && <CheckIcon size={16} color={colors.onAccent} />}</View>
    </View>
  )
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  space: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  box: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chosen: { borderColor: colors.accent, backgroundColor: colors.accent },
})
