import { z } from 'zod'
import { accents, paletteFor, type Accent } from './theme.ts'

// How somebody wants Yatma to look. 'system' is the same as the device.
export type Look = { mode: 'system' | 'light' | 'dark'; accent: Accent }

export const usualLook: Look = { mode: 'system', accent: 'pine' }

const names = accents.map((item) => item.accent)
const saved = z.object({
  mode: z.enum(['system', 'light', 'dark']).catch(usualLook.mode),
  accent: z.enum(names).catch(usualLook.accent),
})

// Reads what was saved. Whatever is missing or unknown is as usual.
export function readLook(text: string | null): Look {
  if (!text) return usualLook
  try {
    return saved.parse(JSON.parse(text))
  } catch {
    return usualLook
  }
}

// The two backgrounds are saved as well. The web page needs one before the app has loaded, when
// it can't work them out.
export function saveLook({ mode, accent }: Look) {
  const { canvas: light } = paletteFor('light', accent)
  const { canvas: dark } = paletteFor('dark', accent)
  return JSON.stringify({ mode, accent, light, dark })
}
