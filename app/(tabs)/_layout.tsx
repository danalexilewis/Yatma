import { Tabs } from 'expo-router/js-tabs'
import { useWindowDimensions, type ColorValue } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { MoreIcon, ProjectsIcon, TasksIcon, TodayIcon } from '../../components/internal/Icons.tsx'
import { useColors } from '../../components/internal/look.tsx'
import { TABLET } from '../../theme.ts'

type IconProps = { color: ColorValue; size: number }

function todayIcon({ color, size }: IconProps) {
  return <TodayIcon color={color} size={size} />
}
function tasksIcon({ color, size }: IconProps) {
  return <TasksIcon color={color} size={size} />
}
function projectsIcon({ color, size }: IconProps) {
  return <ProjectsIcon color={color} size={size} />
}
function moreIcon({ color, size }: IconProps) {
  return <MoreIcon color={color} size={size} />
}

const BAR = 58

// The four places you can always reach on a phone.
export function TabLayout() {
  const colors = useColors()
  const { bottom } = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  // A wide window has the menu at the side instead.
  let display: 'flex' | 'none' = 'flex'
  if (width >= TABLET) display = 'none'
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.onBar,
        tabBarInactiveTintColor: colors.onBar,
        tabBarActiveBackgroundColor: colors.barActive,
        tabBarStyle: { display, height: BAR + bottom, backgroundColor: colors.bar, borderTopWidth: 0 },
        tabBarLabelStyle: { fontSize: 12, lineHeight: 17, fontWeight: '600' },
        sceneStyle: { backgroundColor: colors.canvas },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Today', tabBarIcon: todayIcon }} />
      <Tabs.Screen name="tasks" options={{ title: 'Tasks', tabBarIcon: tasksIcon }} />
      <Tabs.Screen name="projects" options={{ title: 'Projects', tabBarIcon: projectsIcon }} />
      <Tabs.Screen name="more" options={{ title: 'More', tabBarIcon: moreIcon }} />
    </Tabs>
  )
}

export default TabLayout
