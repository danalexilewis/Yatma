import { addDays, weekday } from './calendar.ts'
import { readTime } from './format.ts'

// Reads a brain dump: one thing to a line, each with whatever it says about how long, which day
// and what time. It works on the phone, and only takes words that plainly say one of those.

export type Caught = {
  title: string
  // Minutes it should take.
  minutes: number | null
  day: string | null
  // Minutes after midnight.
  time: number | null
}

const MOST = 50
const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']

const HOURS = /(?:\bfor\s+)?\b(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)(?:\s*(\d{1,2})\s*(?:minutes?|mins?|m)?)?\b/i
const MINUTES = /(?:\bfor\s+)?\b(\d{1,3})\s*(?:minutes?|mins?|m)\b/i
// A time has am or pm or a colon. A bare number counts only after “at” at the end of the line.
const TIMES = [
  /(?:\bat\s+)?\b(\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm))\b/i,
  /(?:\bat\s+)?\b(\d{1,2}:\d{2})\b/i,
  /\bat\s+(\d{1,2})(?=\s*$)/i,
]
// A day counts at either end of a line, so “Write tomorrow’s list” keeps its words.
const DAY = '(today|tomorrow|' + days.join('|') + ')'
const DAYS = [new RegExp('^\\s*(?:on\\s+)?' + DAY + '\\b(?![’\'])[,:]?', 'i'), new RegExp('(?:\\bon\\s+)?\\b' + DAY + '\\s*$', 'i')]

export function readDump(text: string, today: string): Caught[] {
  return text
    .split(/[\n;]+/)
    .map((line) => readLine(line, today))
    .filter((item) => item.title !== '')
    .slice(0, MOST)
}

function readLine(line: string, today: string): Caught {
  // Drops a bullet, a number or an empty box from a pasted list.
  let rest = line.replace(/^\s*(?:[-*•]|\d{1,2}[.)]\s|\[\s?\])\s*/, '')
  let minutes: number | null = null
  let time: number | null = null
  let day: string | null = null

  function take(pattern: RegExp, use: (found: RegExpExecArray) => boolean) {
    const found = pattern.exec(rest)
    if (found && use(found)) rest = rest.slice(0, found.index) + ' ' + rest.slice(found.index + found[0].length)
  }

  take(HOURS, (found) => {
    minutes = Math.round(Number(found[1]) * 60) + Number(found[2] ?? 0)
    return true
  })
  if (minutes === null) {
    take(MINUTES, (found) => {
      minutes = Number(found[1])
      return true
    })
  }
  for (const pattern of TIMES) {
    if (time !== null) break
    take(pattern, (found) => {
      time = readTime(found[1].replace(/\s+/g, '')) ?? null
      return time !== null
    })
  }
  for (const pattern of DAYS) {
    if (day !== null) break
    take(pattern, (found) => {
      day = dayNamed(found[1].toLowerCase(), today)
      return true
    })
  }

  const words = rest.replace(/\s+/g, ' ').replace(/^[\s,.:–-]+|[\s,.:–-]+$/g, '')
  return {
    title: (words.charAt(0).toUpperCase() + words.slice(1)).slice(0, 200),
    minutes: within(minutes),
    day,
    time,
  }
}

// A weekday means the next one, so on a Wednesday, “Wednesday” is a week away.
function dayNamed(name: string, today: string) {
  if (name === 'today') return today
  if (name === 'tomorrow') return addDays(today, 1)
  const away = (days.indexOf(name) - weekday(today) + 7) % 7
  return addDays(today, away || 7)
}

function within(minutes: number | null) {
  if (minutes === null || minutes < 1) return null
  return Math.min(1440, minutes)
}
