import { useState } from 'react'
import { Platform, Pressable, StyleSheet, Text } from 'react-native'
import { radius, space, type Colors } from '../../theme.ts'
import { enterPresses } from './keys.ts'
import { useStyles } from './look.tsx'

// Lets somebody with a keyboard pass the menu. It shows only while the keyboard is on it.
export function SkipLink({ to }: { to: string }) {
  const styles = useStyles(makeStyles)
  const [shown, setShown] = useState(false)
  if (Platform.OS !== 'web') return null
  const skip = () => document.getElementById(to)?.focus()
  return (
    <Pressable
      onPress={skip}
      onFocus={() => setShown(true)}
      onBlur={() => setShown(false)}
      accessibilityRole="link"
      {...enterPresses(skip)}
      style={[styles.link, !shown && styles.away]}
    >
      <Text style={styles.label}>Skip to the page</Text>
    </Pressable>
  )
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  link: { position: 'absolute', top: space.sm, left: space.sm, zIndex: 1, padding: space.md, borderRadius: radius.sm, backgroundColor: colors.surface },
  away: { transform: [{ translateY: -100 }] },
  label: { fontSize: 15, fontWeight: '700', color: colors.accent },
})
