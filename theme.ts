import type { Priority, Quadrant, Scene } from './schema.ts'

// Yatma's palette: paper white, near-black ink, and pine green for anything you can act on.
export const colors = {
  canvas: '#FAFBFA',
  surface: '#FFFFFF',
  wash: '#F0F2F1',
  ink: '#17181C',
  muted: '#4A5260',
  line: '#E3E7E4',
  border: '#818894',
  pine: '#0B6D3C',
  pineSoft: '#E9F3EC',
  onPine: '#FFFFFF',
  danger: '#A42F33',
  bar: '#2F5B46',
  barActive: '#4A7861',
}

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 }
export const radius = { sm: 6, md: 10, lg: 16, pill: 999 }

// Nothing grows wider than this in a browser window.
export const COLUMN = 640

export const quadrantStyle: Record<Quadrant, { label: string; hint: string; color: string; wash: string }> = {
  do: { label: 'Do', hint: 'Important, and soon', color: '#A42F33', wash: '#FBEFEF' },
  schedule: { label: 'Schedule', hint: 'Important, not yet', color: '#2255A7', wash: '#EEF3FB' },
  delegate: { label: 'Delegate', hint: 'Soon, but not for you', color: '#80450D', wash: '#FAF2EA' },
  eliminate: { label: 'Eliminate', hint: 'Neither', color: '#4A5260', wash: '#F1F2F4' },
}

export const priorities: { value: Priority; label: string }[] = [
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
]

// Focus is dark, over one of four drawn scenes.
export const focus = {
  ink: '#F4F8F5',
  muted: '#C3D2CA',
  panel: 'rgba(12, 22, 18, 0.78)',
  line: 'rgba(255, 255, 255, 0.18)',
  accent: '#53E6A5',
  onAccent: '#0C2A1D',
}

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
