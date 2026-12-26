import { createContext, useContext, useEffect } from 'react'
import { Platform } from 'react-native'

// Opens “Jump to…”, which app/_layout.tsx keeps above every screen.
export const JumpContext = createContext<() => void>(() => {})

export function useJump() {
  return useContext(JumpContext)
}

// Command K on a Mac, and Control K elsewhere.
export function useJumpKey(onPress: () => void) {
  useEffect(() => {
    if (Platform.OS !== 'web') return
    function onKey(event: KeyboardEvent) {
      if (event.key.toLowerCase() !== 'k' || event.altKey || event.shiftKey) return
      if (!event.metaKey && !event.ctrlKey) return
      event.preventDefault()
      onPress()
    }
    // Heard before the field somebody is typing in, which keeps its keys to itself.
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onPress])
}

export function jumpKey() {
  if (Platform.OS !== 'web') return ''
  if (/Mac|iPhone|iPad/.test(navigator.userAgent)) return '⌘K'
  return 'Ctrl K'
}
