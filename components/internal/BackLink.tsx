import { router, type Href } from 'expo-router'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { radius, space, type Colors } from '../../theme.ts'
import { ArrowIcon } from './Icons.tsx'
import { enterPresses } from './keys.ts'
import { useStyles } from './look.tsx'

// The way out of a screen that a link opened, where there is nothing to go back to.
export function BackLink({ href, label }: { href: Href; label: string }) {
  const styles = useStyles(makeStyles)
  const go = () => router.replace(href)
  return (
    <Pressable onPress={go} accessibilityRole="link" {...enterPresses(go)} style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
      <View style={styles.arrow}>
        <ArrowIcon size={20} />
      </View>
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  )
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  link: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 44, paddingHorizontal: space.sm, borderRadius: radius.sm },
  arrow: { transform: [{ rotate: '180deg' }] },
  label: { fontSize: 16, lineHeight: 21, fontWeight: '600', color: colors.accent },
  pressed: { opacity: 0.6 },
})
