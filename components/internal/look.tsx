import { createContext, useContext, useLayoutEffect, type ReactNode } from 'react'
import { Platform } from 'react-native'
import { useLook } from '../../client.ts'
import { paletteFor, type Accent, type Colors, type Mode } from '../../theme.ts'

// How every part of a screen finds its colours. They change at once when somebody chooses others.

const Fixed = createContext<Colors | null>(null)

export function useColors(): Colors {
  const fixed = useContext(Fixed)
  const { shown, accent } = useLook()
  if (fixed) return fixed
  return paletteFor(shown, accent)
}

// Draws everything inside it in one look, whatever was chosen. Focus and the previews use it.
export function LookOf({ mode, accent, children }: { mode: Mode; accent: Accent; children: ReactNode }) {
  return <Fixed.Provider value={paletteFor(mode, accent)}>{children}</Fixed.Provider>
}

type Make<T> = (colors: Colors) => T
const made = new WeakMap<Colors, Map<Make<unknown>, unknown>>()

// The styles a file makes from the colours. Each set is made once and then kept.
export function useStyles<T>(make: Make<T>): T {
  const colors = useColors()
  const kept = made.get(colors) ?? new Map<Make<unknown>, unknown>()
  made.set(colors, kept)
  if (!kept.has(make)) kept.set(make, make(colors))
  return kept.get(make) as T
}

// What is around the app in a browser: the page behind it, the browser's own bar, its scrollbars,
// and the ring around whatever the keyboard is on. public/index.html sets them at first.
export function usePageColors(colors: Colors, bar: string) {
  useLayoutEffect(() => {
    if (Platform.OS !== 'web') return
    const page = document.documentElement
    page.style.setProperty('--canvas', colors.canvas)
    page.style.setProperty('--ring', colors.accent)
    page.style.colorScheme = colors.mode
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bar)
  }, [colors, bar])
}
