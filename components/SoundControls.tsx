import { StyleSheet, Text, View } from 'react-native'
import type { SoundState } from '../ambience.ts'
import type { Scene } from '../schema.ts'
import { digits, space, type Colors } from '../theme.ts'
import { SilentIcon, SoundIcon } from './internal/Icons.tsx'
import { useColors, useStyles } from './internal/look.tsx'
import { Button, IconButton } from './internal/parts.tsx'

type Props = {
  scene: Scene
  // From 0 to 1.
  volume: number
  muted: boolean
  state: SoundState
  onChange: (changes: { volume?: number; muted?: boolean }) => void
  // Tries to play it, after a browser or a fault held it back.
  onStart: () => void
}

// Turns the sound of the chosen view off and on, and sets how loud it is.
export function SoundControls({ scene, volume, muted, state, onChange, onStart }: Props) {
  const colors = useColors()
  const styles = useStyles(makeStyles)
  const quiet = scene === 'quiet'
  const percent = Math.round(volume * 100)
  let action = 'Turn the sound off'
  if (muted) action = 'Turn the sound on'
  let start = ''
  if (!quiet && !muted && state === 'waiting') start = 'Start sound'
  if (!quiet && !muted && state === 'failed') start = 'Try again'

  function louder(by: number) {
    onChange({ volume: Math.min(100, Math.max(0, percent + by)) / 100 })
  }

  return (
    <View style={styles.all}>
      <View style={styles.row}>
        <IconButton label={action} filled disabled={quiet} onPress={() => onChange({ muted: !muted })}>
          {muted && <SilentIcon color={colors.accent} />}
          {!muted && <SoundIcon color={colors.accent} />}
        </IconButton>
        <Text style={styles.label}>Volume</Text>
        <IconButton label="Quieter" filled disabled={quiet || percent <= 0} onPress={() => louder(-10)}>
          <Text style={styles.sign}>−</Text>
        </IconButton>
        <Text accessibilityLabel={'Volume ' + percent + '%'} style={[styles.percent, digits]}>
          {percent}%
        </Text>
        <IconButton label="Louder" filled disabled={quiet || percent >= 100} onPress={() => louder(10)}>
          <Text style={styles.sign}>+</Text>
        </IconButton>
      </View>
      <View style={styles.status}>
        <Text accessibilityLiveRegion="polite" style={styles.note}>
          {describe(quiet, muted, state)}
        </Text>
        {start !== '' && <Button label={start} onPress={onStart} />}
      </View>
    </View>
  )
}

function describe(quiet: boolean, muted: boolean, state: SoundState) {
  if (quiet) return 'Quiet has no sound.'
  if (muted) return 'The sound is off.'
  if (state === 'opening') return 'Getting the sound ready…'
  if (state === 'playing') return 'Playing. It stops when you leave Yatma.'
  if (state === 'waiting') return 'Your browser needs a press before it plays sound.'
  if (state === 'failed') return 'The sound can’t play here. Your timer still counts.'
  return 'It plays when you open Focus.'
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  all: { gap: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  label: { flex: 1, paddingLeft: space.sm, fontSize: 15, fontWeight: '600', color: colors.ink },
  percent: { minWidth: 56, textAlign: 'center', fontSize: 15, fontWeight: '600', color: colors.ink },
  sign: { fontSize: 20, fontWeight: '600', color: colors.accent },
  // As high as its button, so nothing moves when one is needed.
  status: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 48 },
  note: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.muted },
})
