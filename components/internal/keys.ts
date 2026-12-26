import { Platform } from 'react-native'

// In a browser, the space bar presses a button but not a checkbox or a choice. This adds it.
export function spacePresses(onPress: () => void): object {
  if (Platform.OS !== 'web') return {}
  return {
    onKeyDown: (event: KeyboardEvent) => {
      if (event.key !== ' ') return
      // Otherwise the page scrolls down as well.
      event.preventDefault()
      onPress()
    },
  }
}
