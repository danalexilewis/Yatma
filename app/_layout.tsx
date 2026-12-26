import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { colors } from '../theme.ts'

// The root of Yatma: the four tabs, with every other screen opening above them.
export function RootLayout() {
  return (
    <>
      <StatusBar style="auto" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.canvas },
          headerTintColor: colors.pine,
          headerTitleStyle: { fontWeight: '700', color: colors.ink },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.canvas },
        }}
      >
        {/* No header of its own, but an iPhone names the way back to it after the title. */}
        <Stack.Screen name="(tabs)" options={{ title: 'Yatma', headerShown: false }} />
        <Stack.Screen name="focus" options={{ headerShown: false, presentation: 'fullScreenModal' }} />
        <Stack.Screen name="review" options={{ title: 'Review the day' }} />
        <Stack.Screen name="matrix" options={{ title: 'Matrix' }} />
        <Stack.Screen name="routines" options={{ title: 'Routines' }} />
        <Stack.Screen name="changes" options={{ title: 'Recent changes' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="tasks/[id]" options={{ title: 'Task' }} />
        <Stack.Screen name="projects/[id]" options={{ title: 'Project' }} />
        <Stack.Screen name="projects/new" options={{ title: 'New project', presentation: 'modal' }} />
      </Stack>
    </>
  )
}

export default RootLayout
