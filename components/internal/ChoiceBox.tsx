import { StyleSheet, View } from 'react-native'
import { colors, radius } from '../../theme.ts'
import { CheckIcon } from './Icons.tsx'

// The square box of something you can choose among several. Its row is what you press.
export function ChoiceBox({ chosen }: { chosen: boolean }) {
  return (
    <View style={styles.space}>
      <View style={[styles.box, chosen && styles.chosen]}>{chosen && <CheckIcon size={16} color={colors.onPine} />}</View>
    </View>
  )
}

const styles = StyleSheet.create({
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
  chosen: { borderColor: colors.pine, backgroundColor: colors.pine },
})
