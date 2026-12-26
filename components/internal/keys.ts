import { Platform } from 'react-native'

// In a browser, the space bar presses a button but not a checkbox or a choice. This adds it.
export function spacePresses(onPress: () => void) {
  return pressedBy(' ', onPress)
}

// Nor does Enter open a link that is drawn by React Native. This adds that.
export function enterPresses(onPress: () => void) {
  return pressedBy('Enter', onPress)
}

function pressedBy(key: string, onPress: () => void): object {
  if (Platform.OS !== 'web') return {}
  return {
    onKeyDown: (event: KeyboardEvent) => {
      if (event.key !== key) return
      // Otherwise the space bar scrolls the page down as well.
      event.preventDefault()
      onPress()
    },
  }
}
