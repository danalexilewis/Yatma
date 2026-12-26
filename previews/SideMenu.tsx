import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { service, today } from '../client.ts'
import { SideMenu } from '../components/SideMenu.tsx'
import { LookOf } from '../components/internal/look.tsx'
import type { Place } from '../places.ts'

// Strata previews the menu of a computer in dark, and the narrow one of a tablet in light.
export function Preview() {
  const [path, setPath] = useState('/')
  const projects = service.listProjects({ today: today() }).map(({ project }) => project)
  const menu = { path, projects, onGo: (place: Place) => setPath(String(place.href)), onJump: () => {} }
  return (
    <View style={styles.both}>
      <LookOf mode="dark" accent="pine">
        <SideMenu {...menu} narrow={false} />
      </LookOf>
      <LookOf mode="light" accent="pine">
        <SideMenu {...menu} narrow />
      </LookOf>
    </View>
  )
}

const styles = StyleSheet.create({
  both: { flexDirection: 'row', gap: 24, height: 720 },
})
