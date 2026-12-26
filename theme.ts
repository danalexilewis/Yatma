import type { Priority, Quadrant, Scene } from './schema.ts'

export type Mode = 'light' | 'dark'
export type Accent = 'pine' | 'ocean' | 'teal' | 'violet' | 'amber' | 'coral' | 'rose' | 'slate'

// The colours somebody can choose for anything you can act on. Each has a dark shade for a
// light background, a light shade for a dark one, and what to write on top of the light shade.
export const accents: { accent: Accent; label: string; light: string; dark: string; onDark: string }[] = [
  { accent: 'pine', label: 'Pine', light: '#0B6D3C', dark: '#53E6A5', onDark: '#0C2A1D' },
  { accent: 'ocean', label: 'Ocean', light: '#2056C4', dark: '#9EC1FF', onDark: '#061433' },
  { accent: 'teal', label: 'Teal', light: '#006862', dark: '#72E8DF', onDark: '#042624' },
  { accent: 'violet', label: 'Violet', light: '#5C42BC', dark: '#CBBEFF', onDark: '#1A1033' },
  { accent: 'amber', label: 'Amber', light: '#935004', dark: '#FFD066', onDark: '#2A1D05' },
  { accent: 'coral', label: 'Coral', light: '#A9431F', dark: '#FFB995', onDark: '#2A1208' },
  { accent: 'rose', label: 'Rose', light: '#B22E56', dark: '#FFA0BB', onDark: '#2A0A14' },
  { accent: 'slate', label: 'Slate', light: '#3E4856', dark: '#D5DCE6', onDark: '#12161C' },
]

type Pair = { color: string; wash: string }

// Every colour on a screen. A screen gets these from `useColors()`, so it follows the choice.
export type Colors = {
  mode: Mode
  canvas: string
  surface: string
  wash: string
  ink: string
  muted: string
  line: string
  border: string
  accent: string
  accentSoft: string
  onAccent: string
  danger: string
  dangerSoft: string
  // The menu: at the foot of a phone, or at the side of a wider screen.
  bar: string
  barActive: string
  onBar: string
  barMuted: string
  // Dims the screen behind a sheet.
  veil: string
  shadow: string
  quadrants: Record<Quadrant, Pair>
  // Focus is dark in both modes, and takes only its accent from the choice.
  focus: { ink: string; muted: string; panel: string; line: string; accent: string; onAccent: string }
}

const WHITE = '#FFFFFF'
const focusInk = { ink: '#F4F8F5', muted: '#C3D2CA', panel: 'rgba(12, 22, 18, 0.78)', line: 'rgba(255, 255, 255, 0.18)' }

// Paper white, near-black ink, and pine green for anything you can act on.
const lightPine: Colors = {
  mode: 'light',
  canvas: '#FAFBFA',
  surface: WHITE,
  wash: '#F0F2F1',
  ink: '#17181C',
  muted: '#4A5260',
  line: '#E3E7E4',
  border: '#818894',
  accent: '#0B6D3C',
  accentSoft: '#E9F3EC',
  onAccent: WHITE,
  danger: '#A42F33',
  dangerSoft: '#FBEFEF',
  bar: '#2F5B46',
  barActive: '#4A7861',
  onBar: WHITE,
  barMuted: '#D5DEDA',
  veil: 'rgba(17, 18, 22, 0.48)',
  shadow: '0 6px 18px rgba(23, 24, 28, 0.18)',
  quadrants: {
    do: { color: '#A42F33', wash: '#FBEFEF' },
    schedule: { color: '#2255A7', wash: '#EEF3FB' },
    delegate: { color: '#80450D', wash: '#FAF2EA' },
    eliminate: { color: '#4A5260', wash: '#F1F2F4' },
  },
  focus: { ...focusInk, accent: '#53E6A5', onAccent: '#0C2A1D' },
}

type Choice = (typeof accents)[number]

// Another accent on the same paper, with a trace of it in the greys.
function lightWith({ light, dark, onDark }: Choice): Colors {
  const bar = mix(light, '#4A5058', 0.5)
  return {
    ...lightPine,
    canvas: mix(WHITE, light, 0.02),
    wash: mix('#F4F5F6', light, 0.025),
    line: mix('#E9EAEC', light, 0.035),
    accent: light,
    accentSoft: mix(WHITE, light, 0.09),
    bar,
    barActive: mix(bar, WHITE, 0.12),
    barMuted: mix(bar, WHITE, 0.8),
    focus: { ...focusInk, accent: dark, onAccent: onDark },
  }
}

// The same layers after dark: what is nearer to you is lighter, instead of whiter.
function darkWith({ light, dark, onDark }: Choice): Colors {
  const surface = mix('#1C1E22', dark, 0.03)
  const bar = mix(light, '#23262B', 0.68)
  const quadrant = (color: string) => ({ color, wash: mix(surface, color, 0.09) })
  return {
    mode: 'dark',
    canvas: mix('#121316', dark, 0.02),
    surface,
    wash: mix('#26282E', dark, 0.035),
    ink: '#F4F5F7',
    muted: '#BBC3D1',
    line: mix('#2C2F36', dark, 0.05),
    border: '#828B99',
    accent: dark,
    accentSoft: mix(surface, dark, 0.12),
    onAccent: onDark,
    danger: '#FF9198',
    dangerSoft: mix(surface, '#FF9198', 0.12),
    bar,
    barActive: mix(bar, WHITE, 0.14),
    onBar: WHITE,
    barMuted: mix(bar, WHITE, 0.72),
    veil: 'rgba(0, 0, 0, 0.62)',
    shadow: '0 6px 18px rgba(0, 0, 0, 0.5)',
    quadrants: {
      do: quadrant('#FF9198'),
      schedule: quadrant('#9EC1FF'),
      delegate: quadrant('#E7B008'),
      eliminate: quadrant('#BBC3D1'),
    },
    focus: { ...focusInk, accent: dark, onAccent: onDark },
  }
}

function paletteOf(mode: Mode, choice: Choice) {
  if (mode === 'dark') return darkWith(choice)
  if (choice.accent === 'pine') return lightPine
  return lightWith(choice)
}

// Each is made once, so a screen can tell that its colours haven't changed.
const palettes = new Map<string, Colors>()
for (const choice of accents) {
  palettes.set('light ' + choice.accent, paletteOf('light', choice))
  palettes.set('dark ' + choice.accent, paletteOf('dark', choice))
}

export function paletteFor(mode: Mode, accent: Accent) {
  return palettes.get(mode + ' ' + accent) ?? lightPine
}

function channels(color: string) {
  return [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16))
}

// One colour with some of another in it. 0 is all of the first, and 1 is all of the second.
export function mix(from: string, to: string, amount: number) {
  const other = channels(to)
  const mixed = channels(from).map((part, i) => Math.round(part + (other[i] - part) * amount))
  return '#' + mixed.map((part) => part.toString(16).padStart(2, '0')).join('').toUpperCase()
}

// How light a colour looks, from 0 to 1, as WCAG counts it.
function lightness(color: string) {
  const [red, green, blue] = channels(color).map((part) => {
    const share = part / 255
    if (share <= 0.04045) return share / 12.92
    return ((share + 0.055) / 1.055) ** 2.4
  })
  return red * 0.2126 + green * 0.7152 + blue * 0.0722
}

// How far apart two colours are, from 1 to 21. Words need 4.5, and controls and bars need 3.
export function contrast(a: string, b: string) {
  const [darker, lighter] = [lightness(a), lightness(b)].toSorted((x, y) => x - y)
  return (lighter + 0.05) / (darker + 0.05)
}

// A colour somebody chose for a project, moved away from the background until it can be read.
export function legible(color: string, { mode, accentSoft }: Colors) {
  let away = '#000000'
  if (mode === 'dark') away = WHITE
  let readable = color
  while (contrast(readable, accentSoft) < 4.5) readable = mix(readable, away, 0.04)
  return readable
}

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 }
export const radius = { sm: 6, md: 10, lg: 16, pill: 999 }

// Nothing grows wider than this in a browser window.
export const COLUMN = 640

// How wide a window has to be for the menu at the side instead of the tabs, and for that menu to
// have room for words. Focus puts its controls beside the view from the second one.
export const TABLET = 769
export const DESKTOP = 1000

export const quadrantWords: Record<Quadrant, { label: string; hint: string }> = {
  do: { label: 'Do', hint: 'Important, and soon' },
  schedule: { label: 'Schedule', hint: 'Important, not yet' },
  delegate: { label: 'Delegate', hint: 'Soon, but not for you' },
  eliminate: { label: 'Eliminate', hint: 'Neither' },
}

export const priorities: { value: Priority; label: string }[] = [
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
]

// What Focus can have behind it. Each view but the quiet one has a sound.
export const scenes: { scene: Scene; label: string; far: string; near: string }[] = [
  { scene: 'quiet', label: 'Quiet', far: '#86A496', near: '#263B36' },
  { scene: 'forest', label: 'Forest', far: '#9AB794', near: '#173D30' },
  { scene: 'rain', label: 'Rain', far: '#9BB8C7', near: '#273E50' },
  { scene: 'ocean', label: 'Ocean', far: '#8CC8C5', near: '#174A5C' },
]

// Colours a project can have.
export const projectColors = ['#0B6D3C', '#2255A7', '#A0522D', '#80450D', '#A42F33', '#5B4AA0', '#1F7A8C', '#4A5260']

// Behind a task that has no project. Each is dark enough for white letters.
export const coverColors = ['#2F4F45', '#3D4A6B', '#5A4638', '#4A3D55', '#35524A', '#5A3D3D', '#3D4F5A', '#4F4A32']

// Digits that keep one width, so a clock doesn't wobble as it counts.
export const digits = { fontVariant: ['tabular-nums' as const] }
