import { HStack, Spacer, Text, VStack } from '@expo/ui/swift-ui'
import { font, foregroundStyle, lineLimit, monospacedDigit, multilineTextAlignment, padding, frame } from '@expo/ui/swift-ui/modifiers'
import { createLiveActivity, type LiveActivityEnvironment } from 'expo-widgets'
import type { Running } from './notices.ts'

// What the Lock Screen and the Dynamic Island draw. The phone runs this by itself, apart from the
// app, so it may use only what it is given. The clock counts down without Yatma being open.
function YatmaActivity(running: Running, environment: LiveActivityEnvironment) {
  'widget'
  const over = environment.isStale === true
  const timer = { lower: new Date(running.startedAt), upper: new Date(running.endsAt) }
  const quiet = foregroundStyle({ type: 'hierarchical', style: 'secondary' })
  let after = ''
  if (running.next !== '') after = 'Next: ' + running.next
  if (over) after = 'Time’s up. Finish it, or give it more.'
  const clock = (size: number) => (
    <Text
      timerInterval={timer}
      modifiers={[font({ size, weight: 'bold' }), monospacedDigit(), multilineTextAlignment('trailing'), frame({ maxWidth: size * 3.4, alignment: 'trailing' })]}
    />
  )
  const title = <Text modifiers={[font({ size: 17, weight: 'semibold' }), lineLimit(2)]}>{running.title}</Text>
  const next = <Text modifiers={[font({ size: 13 }), quiet, lineLimit(1)]}>{after}</Text>

  return {
    banner: (
      <HStack spacing={12} modifiers={[padding({ all: 16 })]}>
        <VStack alignment="leading" spacing={4}>
          {title}
          {next}
        </VStack>
        <Spacer />
        {clock(28)}
      </HStack>
    ),
    compactLeading: <Text modifiers={[font({ size: 13, weight: 'semibold' }), lineLimit(1), frame({ maxWidth: 80 })]}>{running.title}</Text>,
    compactTrailing: clock(14),
    minimal: clock(12),
    expandedLeading: title,
    expandedTrailing: clock(24),
    expandedBottom: next,
  }
}

const activity = createLiveActivity('YatmaActivity', YatmaActivity)

// Starts, updates or ends the activity so that it shows what is under way.
export function showActivity(running: Running | null) {
  try {
    const shown = activity.getInstances()
    if (!running) {
      for (const one of shown) one.end('immediate')
      return
    }
    const until = new Date(running.endsAt)
    const [first, ...spare] = shown
    for (const one of spare) one.end('immediate')
    if (first) first.update(running, until)
    else activity.start(running, 'yatma://focus', until)
  } catch {
    // Somebody may have turned Live Activities off. The rest of Yatma carries on.
  }
}
