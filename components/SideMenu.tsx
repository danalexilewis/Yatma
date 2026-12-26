import type { ComponentType, ReactNode } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View, type ColorValue } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { newTask, placeCalled, type Place } from '../places.ts'
import type { Project } from '../schema.ts'
import { radius, space, type Colors } from '../theme.ts'
import { Cover } from './internal/Cover.tsx'
import {
  FocusIcon,
  JumpIcon,
  MatrixIcon,
  PlusIcon,
  ProjectsIcon,
  ReviewIcon,
  RoutineIcon,
  SettingsIcon,
  TasksIcon,
  TodayIcon,
  UndoIcon,
} from './internal/Icons.tsx'
import { jumpKey } from './internal/jump.ts'
import { enterPresses } from './internal/keys.ts'
import { useColors, useStyles } from './internal/look.tsx'

type Icon = ComponentType<{ size?: number; color?: ColorValue }>
// `short` is for the narrow menu.
type Item = { place: Place; Icon: Icon; short?: string }

const items: Item[] = [
  { place: placeCalled('today'), Icon: TodayIcon },
  { place: placeCalled('tasks'), Icon: TasksIcon },
  { place: placeCalled('projects'), Icon: ProjectsIcon },
  { place: placeCalled('matrix'), Icon: MatrixIcon },
  { place: placeCalled('review'), Icon: ReviewIcon, short: 'Review' },
  { place: placeCalled('routines'), Icon: RoutineIcon },
  { place: placeCalled('changes'), Icon: UndoIcon, short: 'Changes' },
]
const lastItems: Item[] = [
  { place: placeCalled('focus'), Icon: FocusIcon },
  { place: placeCalled('settings'), Icon: SettingsIcon },
]

type Props = {
  // The address on the screen now, such as /projects/shed.
  path: string
  // The projects under way.
  projects: Project[]
  // Icons with a small word beneath, for a tablet.
  narrow: boolean
  onGo: (place: Place) => void
  onJump: () => void
}

// The way around on a tablet or a computer, instead of the tabs. It is always there.
export function SideMenu({ path, projects, narrow, onGo, onJump }: Props) {
  const styles = useStyles(makeStyles)
  const { top, bottom, left } = useSafeAreaInsets()

  function entry({ place, Icon, short }: Item) {
    return (
      <Entry
        key={place.id}
        label={place.title}
        short={short}
        Icon={Icon}
        narrow={narrow}
        here={path === place.href}
        onPress={() => onGo(place)}
      />
    )
  }

  return (
    <View
      role="navigation"
      accessibilityLabel="Yatma"
      style={[styles.menu, narrow && styles.narrow, { paddingTop: top + space.md, paddingBottom: bottom + space.md, marginLeft: left }]}
    >
      {!narrow && <Text style={styles.name}>Yatma</Text>}
      <Entry label="Jump to…" short="Jump" hint={jumpKey()} Icon={JumpIcon} narrow={narrow} action onPress={onJump} />
      <Entry label={newTask.title} Icon={PlusIcon} narrow={narrow} action onPress={() => onGo(newTask)} />
      <View style={styles.rule} />
      <ScrollView style={styles.middle} contentContainerStyle={styles.items}>
        {items.map(entry)}
        {!narrow && projects.length > 0 && <Text style={styles.heading}>Under way</Text>}
        {!narrow &&
          projects.map((project) => (
            <Entry
              key={project.id}
              label={project.title}
              picture={<Cover project={project} size={24} />}
              here={path === '/projects/' + project.id}
              onPress={() => onGo({ id: project.id, href: `/projects/${project.id}`, title: project.title, about: 'Project' })}
            />
          ))}
      </ScrollView>
      <View style={styles.rule} />
      {lastItems.map(entry)}
    </View>
  )
}

type EntryProps = {
  label: string
  short?: string
  // The keys that do the same.
  hint?: string
  Icon?: Icon
  picture?: ReactNode
  narrow?: boolean
  here?: boolean
  // Does something here, instead of going somewhere.
  action?: boolean
  onPress: () => void
}

function Entry({ label, short = label, hint = '', Icon, picture, narrow = false, here = false, action = false, onPress }: EntryProps) {
  const colors = useColors()
  const styles = useStyles(makeStyles)
  let role: 'link' | 'button' = 'link'
  let keys = enterPresses(onPress)
  if (action) {
    role = 'button'
    keys = {}
  }
  let words = label
  if (narrow) words = short
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={role}
      accessibilityLabel={label}
      {...keys}
      {...currentPage(here)}
      style={({ pressed }) => [styles.entry, narrow && styles.narrowEntry, here && styles.here, pressed && styles.pressed]}
    >
      {Icon && <Icon size={22} color={colors.onBar} />}
      {picture}
      <Text numberOfLines={1} style={[styles.words, narrow && styles.narrowWords, here && styles.hereWords]}>
        {words}
      </Text>
      {!narrow && hint !== '' && <Text style={styles.hint}>{hint}</Text>}
    </Pressable>
  )
}

function currentPage(here: boolean): object {
  if (!here) return {}
  return { 'aria-current': 'page' }
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  menu: { width: 248, gap: 2, paddingHorizontal: space.md, backgroundColor: colors.bar },
  narrow: { width: 88, paddingHorizontal: space.sm },
  name: { paddingHorizontal: space.md, paddingBottom: space.sm, fontSize: 20, lineHeight: 28, fontWeight: '700', letterSpacing: -0.4, color: colors.onBar },
  rule: { height: 1, marginVertical: space.sm, marginHorizontal: space.md, backgroundColor: colors.barActive },
  middle: { flex: 1 },
  items: { gap: 2 },
  heading: { paddingHorizontal: space.md, paddingTop: space.lg, paddingBottom: space.xs, fontSize: 13, lineHeight: 18, color: colors.barMuted },
  entry: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 44, paddingHorizontal: space.md, borderRadius: radius.sm },
  narrowEntry: { flexDirection: 'column', justifyContent: 'center', gap: 2, minHeight: 54, paddingHorizontal: 0 },
  here: { backgroundColor: colors.barActive },
  pressed: { opacity: 0.7 },
  words: { flex: 1, fontSize: 15, lineHeight: 20, fontWeight: '500', color: colors.onBar },
  narrowWords: { flexGrow: 0, flexBasis: 'auto', fontSize: 12, lineHeight: 16 },
  hereWords: { fontWeight: '700' },
  hint: { fontSize: 13, lineHeight: 18, color: colors.barMuted },
})
