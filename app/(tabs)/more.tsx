import { router } from 'expo-router'
import type { ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { ArrowIcon, FocusIcon, JumpIcon, MatrixIcon, ReviewIcon, RoutineIcon, SettingsIcon, UndoIcon } from '../../components/internal/Icons.tsx'
import { useJump } from '../../components/internal/jump.ts'
import { enterPresses } from '../../components/internal/keys.ts'
import { useColors, useStyles } from '../../components/internal/look.tsx'
import { Page, TabHeader } from '../../components/internal/Page.tsx'
import { placeCalled } from '../../places.ts'
import { radius, space, type Colors } from '../../theme.ts'

const rows: { id: string; icon: ReactNode }[] = [
  { id: 'matrix', icon: <MatrixIcon /> },
  { id: 'review', icon: <ReviewIcon /> },
  { id: 'focus', icon: <FocusIcon /> },
  { id: 'routines', icon: <RoutineIcon /> },
  { id: 'changes', icon: <UndoIcon /> },
  { id: 'settings', icon: <SettingsIcon /> },
]

// More, the last tab: the way to everything else.
export function More() {
  const styles = useStyles(makeStyles)
  const jump = useJump()
  return (
    <>
      <TabHeader title="More" note="Everything else" />
      <Page>
        <View style={styles.list}>
          <Row title="Jump to…" about="Straight to a task, a project or a screen" icon={<JumpIcon />} role="button" onPress={jump} />
          {rows.map(({ id, icon }) => {
            const { href, title, about } = placeCalled(id)
            return <Row key={id} title={title} about={about} icon={icon} role="link" onPress={() => router.push(href)} />
          })}
        </View>
      </Page>
    </>
  )
}

export default More

type RowProps = { title: string; about: string; icon: ReactNode; role: 'link' | 'button'; onPress: () => void }

function Row({ title, about, icon, role, onPress }: RowProps) {
  const colors = useColors()
  const styles = useStyles(makeStyles)
  // A button has this already.
  let keys = {}
  if (role === 'link') keys = enterPresses(onPress)
  return (
    <Pressable onPress={onPress} accessibilityRole={role} {...keys} style={({ pressed }) => [styles.place, pressed && styles.pressed]}>
      {icon}
      <View style={styles.words}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.about}>{about}</Text>
      </View>
      <ArrowIcon size={20} color={colors.muted} />
    </Pressable>
  )
}

const makeStyles = (colors: Colors) => StyleSheet.create({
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
