import { router, type Href } from 'expo-router'
import type { ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { ArrowIcon, FocusIcon, MatrixIcon, ReviewIcon, RoutineIcon, SettingsIcon, UndoIcon } from '../../components/internal/Icons.tsx'
import { Page, TabHeader } from '../../components/internal/Page.tsx'
import { colors, radius, space } from '../../theme.ts'

const places: { href: Href; title: string; about: string; icon: ReactNode }[] = [
  { href: '/matrix', title: 'Matrix', about: 'Sort tasks by how important and how soon', icon: <MatrixIcon /> },
  { href: '/review', title: 'Review the day', about: 'Fit today to the time you have', icon: <ReviewIcon /> },
  { href: '/focus', title: 'Focus', about: 'One thing at a time, against its clock', icon: <FocusIcon /> },
  { href: '/routines', title: 'Routines', about: 'Things you do together, added in one go', icon: <RoutineIcon /> },
  { href: '/changes', title: 'Recent changes', about: 'See what you did today, and undo any of it', icon: <UndoIcon /> },
  { href: '/settings', title: 'Settings', about: 'Breaks, times and the view behind Focus', icon: <SettingsIcon /> },
]

// More, the last tab: the way to everything else.
export function More() {
  return (
    <>
      <TabHeader title="More" note="Everything else" />
      <Page>
        <View style={styles.list}>
          {places.map(({ href, title, about, icon }) => (
            <Pressable
              key={title}
              onPress={() => router.push(href)}
              accessibilityRole="link"
              style={({ pressed }) => [styles.place, pressed && styles.pressed]}
            >
              {icon}
              <View style={styles.words}>
                <Text style={styles.title}>{title}</Text>
                <Text style={styles.about}>{about}</Text>
              </View>
              <ArrowIcon size={20} color={colors.muted} />
            </Pressable>
          ))}
        </View>
      </Page>
    </>
  )
}

export default More

const styles = StyleSheet.create({
  list: { borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  place: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    minHeight: 68,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
  },
  pressed: { opacity: 0.6 },
  words: { flex: 1, gap: 2 },
  title: { fontSize: 16, lineHeight: 21, fontWeight: '600', color: colors.ink },
  about: { fontSize: 13, lineHeight: 18, color: colors.muted },
})
