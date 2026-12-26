import { useEffect, useState } from 'react'
import { AccessibilityInfo, Animated } from 'react-native'

// Whether somebody has asked their phone or computer for less movement.
export function useLessMotion() {
  const [less, setLess] = useState(false)
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setLess)
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setLess)
    return () => listener.remove()
  }, [])
  return less
}

export function slide(value: Animated.Value, to: number, less: boolean, onEnd?: () => void) {
  let duration = 180
  if (less) duration = 0
  Animated.timing(value, { toValue: to, duration, useNativeDriver: false }).start(({ finished }) => {
    if (finished) onEnd?.()
  })
}
