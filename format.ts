import { addDays, daysBetween } from './calendar.ts'

const MINUTE = 60 * 1000

// A space that never breaks, so 30 min stays on one line.
const NBSP = '\u00a0'

// 90 minutes is 1 h 30 min.
export function duration(minutes: number) {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (hours === 0) return rest + NBSP + 'min'
  if (rest === 0) return hours + NBSP + 'h'
  return hours + NBSP + 'h' + NBSP + rest + NBSP + 'min'
}

// Milliseconds as a countdown: 9:58, or 1:09:58 for more than an hour.
export function countdown(ms: number) {
  const seconds = Math.max(0, Math.ceil(ms / 1000))
  const minutes = Math.floor(seconds / 60)
  const tail = String(seconds % 60).padStart(2, '0')
  if (minutes < 60) return minutes + ':' + tail
  return Math.floor(minutes / 60) + ':' + String(minutes % 60).padStart(2, '0') + ':' + tail
}

export function spent(ms: number) {
  return duration(Math.round(ms / MINUTE))
}

// What the clock counted, as how long a task took: whole minutes, or nothing if it hardly ran.
export function counted(ms: number) {
  const minutes = Math.round(ms / MINUTE)
  if (minutes < 1) return undefined
  return Math.min(1440, minutes)
}

// The day a moment falls on where you are, as 2026-12-26.
export function dayOf(at: number) {
  const date = new Date(at)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  return date.getFullYear() + '-' + month + '-' + String(date.getDate()).padStart(2, '0')
}

// The moment a number of minutes after midnight falls on a day, where you are.
export function momentOf(day: string, minutes: number) {
  const date = new Date(day + 'T00:00:00')
  date.setHours(0, minutes, 0, 0)
  return date.getTime()
}

// Reads a time somebody typed, such as 14:00, 2pm, 2.30 pm or 1430, as minutes after midnight.
// Without am or pm, one to six o'clock means the afternoon. Returns undefined when it isn't one.
export function readTime(text: string) {
  const found = /^(\d{1,2})(?:[:.]?(\d{2}))?\s*(am|pm)?$/i.exec(text.trim())
  if (!found) return
  let hour = Number(found[1])
  const minute = Number(found[2] ?? 0)
  const half = found[3]?.toLowerCase()
  if (minute > 59 || hour > 23 || (half && (hour < 1 || hour > 12))) return
  if (half) hour = hour % 12
  if (half === 'pm') hour += 12
  // A leading nought, as in 02:00, means what it says.
  if (!half && hour >= 1 && hour <= 6 && !found[1].startsWith('0')) hour += 12
  return hour * 60 + minute
}

export function clockTime(at: number) {
  return new Date(at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

// A day as people say it: Today, Tomorrow, Fri, or 14 Jan.
export function dayLabel(day: string, today: string) {
  const away = daysBetween(today, day)
  if (away === 0) return 'Today'
  if (away === 1) return 'Tomorrow'
  if (away === -1) return 'Yesterday'
  const date = new Date(day + 'T12:00:00Z')
  if (away > 1 && away < 7) return date.toLocaleDateString(undefined, { weekday: 'long', timeZone: 'UTC' })
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' })
}

// The same inside a sentence: today, tomorrow, Friday, or 14 Jan.
export function dayInWords(day: string, today: string) {
  const away = daysBetween(today, day)
  if (Math.abs(away) <= 1) return dayLabel(day, today).toLowerCase()
  return dayLabel(day, today)
}

export function longDay(day: string) {
  return new Date(day + 'T12:00:00Z').toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  })
}

export function plural(count: number, one: string, many: string) {
  if (count === 1) return count + ' ' + one
  return count + ' ' + many
}

// Reads a date somebody typed, such as 2026-12-26. Returns undefined when it isn't one.
export function readDay(text: string) {
  const day = text.trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return
  if (Number.isNaN(Date.parse(day + 'T00:00:00Z')) || addDays(day, 0) !== day) return
  return day
}
