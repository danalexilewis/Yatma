import { router, Stack, usePathname, type Href } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { StyleSheet, useWindowDimensions, View } from 'react-native'
import { service, today, useWorkspace } from '../client.ts'
import { Jump } from '../components/Jump.tsx'
import { SideMenu } from '../components/SideMenu.tsx'
import { BackLink } from '../components/internal/BackLink.tsx'
import { JumpContext, useJumpKey } from '../components/internal/jump.ts'
import { useColors, usePageColors, useStyles } from '../components/internal/look.tsx'
import { SkipLink } from '../components/internal/SkipLink.tsx'
import type { Place } from '../places.ts'
import { DESKTOP, scenes, TABLET, type Colors } from '../theme.ts'

// The root of Yatma: the four tabs, with every other screen opening above them. A wide window has
// a menu at the side instead of the tabs.
export function RootLayout() {
  useWorkspace()
  const colors = useColors()
  const styles = useStyles(makeStyles)
  const { width } = useWindowDimensions()
  const path = usePathname()
  const [jumping, setJumping] = useState(false)
  const toggleJump = useCallback(() => setJumping((open) => !open), [])
  useJumpKey(toggleJump)

  // A link can open any screen first. There is nothing to go back to then, so its header names a way
  // out. Otherwise the header has its usual arrow.
  const opened = useRef(path)
  const [first, setFirst] = useState(true)
  useLayoutEffect(() => {
    // The router can't say until it has drawn a screen.
    if (path !== opened.current) setFirst(!router.canGoBack())
    opened.current = ''
  }, [path])
  function wayOut(href: Href, label: string) {
    if (!first) return {}
    return { headerLeft: () => <BackLink href={href} label={label} /> }
  }

  const inFocus = path === '/focus'
  const { scene } = service.readPreferences({})
  // Focus fills the window with its view, and is dark in both looks.
  let around = colors
  let bar = colors.canvas
  if (inFocus) {
    around = { ...colors, accent: colors.focus.accent }
    bar = scenes.find((item) => item.scene === scene)?.far ?? bar
  }
  usePageColors(around, bar)
  let status: 'light' | 'dark' = 'dark'
  if (inFocus || colors.mode === 'dark') status = 'light'

  const projects = service.listProjects({ today: today() }).map((row) => row.project)
  const hasMenu = width >= TABLET && !inFocus

  function go(place: Place) {
    setJumping(false)
    open(place.href, path)
  }

  return (
    <JumpContext.Provider value={toggleJump}>
      <StatusBar style={status} />
      {hasMenu && <SkipLink to={CONTENT} />}
      <View style={styles.app}>
        {hasMenu && <SideMenu path={path} projects={projects} narrow={width < DESKTOP} onGo={go} onJump={toggleJump} />}
        <View id={CONTENT} tabIndex={-1} style={styles.content}>
          <Stack
            screenOptions={{
              headerStyle: { backgroundColor: colors.canvas },
              headerTintColor: colors.accent,
              headerTitleStyle: { fontWeight: '700', color: colors.ink },
              headerShadowVisible: false,
              contentStyle: { backgroundColor: colors.canvas },
            }}
          >
            {/* No header of its own, but an iPhone names the way back to it after the title. */}
            <Stack.Screen name="(tabs)" options={{ title: 'Yatma', headerShown: false }} />
            <Stack.Screen name="focus" options={{ headerShown: false, presentation: 'fullScreenModal' }} />
            <Stack.Screen name="review" options={{ title: 'Review the day', ...wayOut('/', 'Today') }} />
            <Stack.Screen name="matrix" options={{ title: 'Matrix', ...wayOut('/', 'Today') }} />
            <Stack.Screen name="routines" options={{ title: 'Routines', ...wayOut('/', 'Today') }} />
            <Stack.Screen name="changes" options={{ title: 'Recent changes', ...wayOut('/', 'Today') }} />
            <Stack.Screen name="settings" options={{ title: 'Settings', ...wayOut('/', 'Today') }} />
            <Stack.Screen name="tasks/[id]" options={{ title: 'Task', ...wayOut('/tasks', 'Tasks') }} />
            <Stack.Screen name="projects/[id]" options={{ title: 'Project', ...wayOut('/projects', 'Projects') }} />
            <Stack.Screen name="projects/new" options={{ title: 'New project', presentation: 'modal', ...wayOut('/projects', 'Projects') }} />
          </Stack>
        </View>
      </View>
      <Jump
        open={jumping}
        projects={projects}
        tasks={service.listTasks({ today: today(), show: 'all' })}
        onGo={go}
        onClose={() => setJumping(false)}
      />
    </JumpContext.Provider>
  )
}

export default RootLayout

const CONTENT = 'content'
const tabs = ['/', '/tasks', '/projects', '/more']

// Goes somewhere from the menu or from “Jump to…”. A screen above the tabs gives way to the next
// one, so going round and round leaves one step back, and not twenty.
function open(href: Href, from: string) {
  const isTab = tabs.includes(String(href).split('?')[0])
  if (tabs.includes(from)) router.navigate(href)
  else if (!isTab) router.replace(href)
  // Back down to the tabs. Strata's canvas has no dismissTo, and does this by itself.
  else if (typeof router.dismissTo === 'function') router.dismissTo(href)
  else router.navigate(href)
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  app: { flex: 1, flexDirection: 'row', backgroundColor: colors.canvas },
  content: { flex: 1, minWidth: 0 },
})
