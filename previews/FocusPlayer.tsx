import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { at, service } from '../client.ts'
import { FocusPlayer } from '../components/FocusPlayer.tsx'
import { Scene } from '../components/internal/Scene.tsx'

// Strata previews the top of the sample stack. The clock stands still here.
export function Preview() {
  const [running, setRunning] = useState(false)
  const [first, ...next] = service.viewDay(at()).stack
  return (
    <View style={styles.screen}>
      <Scene scene="quiet" />
      <FocusPlayer
        item={{ ...first, running }}
        next={next}
        onPlay={() => setRunning(true)}
        onPause={() => setRunning(false)}
        onResize={() => {}}
        onTick={() => {}}
        onFinish={() => {}}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flexGrow: 1, minHeight: 640, alignItems: 'center', justifyContent: 'center', padding: 16 },
})
