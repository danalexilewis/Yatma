import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { space } from '../theme.ts'
import { DayPicker } from './internal/DayPicker.tsx'
import { Button } from './internal/parts.tsx'

type Props = {
  today: string
  first: boolean
  last: boolean
  // Moving it to the other list, in words such as “Add to today”.
  across: string
  // Why it has to stay in today for now, such as its clock running.
  busy: boolean
  onStep: (to: 'up' | 'down') => void
  onAcross: () => void
  onDay: (day: string) => void
  onOpen: () => void
}

// Every place a drag can put a task in the review, as buttons.
export function MoveMenu({ today, first, last, across, busy, onStep, onAcross, onDay, onOpen }: Props) {
  const [choosing, setChoosing] = useState(false)
  return (
    <View style={styles.menu}>
      <View style={styles.row}>
        <Button label="Up" disabled={first} onPress={() => onStep('up')} />
        <Button label="Down" disabled={last} onPress={() => onStep('down')} />
        <Button label={across} disabled={busy} onPress={onAcross} />
        <Button label="Another day" disabled={busy} onPress={() => setChoosing(!choosing)} />
        <Button label="Open task" onPress={onOpen} />
      </View>
      {choosing && !busy && (
        <DayPicker
          label="Move it to"
          today={today}
          value={null}
          later
          onChange={(day) => {
            if (day) onDay(day)
          }}
        />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  menu: { gap: space.lg },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
})
