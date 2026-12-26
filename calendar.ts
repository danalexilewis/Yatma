// Dates written as 2026-12-26. They are counted in UTC, so a clock change never moves a day.
const DAY = 24 * 60 * 60 * 1000

function toUtc(day: string) {
  return Date.parse(day + 'T00:00:00Z')
}

export function addDays(day: string, count: number) {
  return new Date(toUtc(day) + count * DAY).toISOString().slice(0, 10)
}

export function daysBetween(from: string, to: string) {
  return Math.round((toUtc(to) - toUtc(from)) / DAY)
}

// 0 is Monday and 6 is Sunday.
export function weekday(day: string) {
  return (new Date(toUtc(day)).getUTCDay() + 6) % 7
}

export function firstOfNextMonth(day: string) {
  const date = new Date(toUtc(day))
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1)).toISOString().slice(0, 10)
}

// The quick choices for when to do something.
export function presets(today: string) {
  return [
    { label: 'Today', day: today },
    { label: 'Tomorrow', day: addDays(today, 1) },
    { label: 'This week', day: addDays(today, 6 - weekday(today)) },
    { label: 'Next week', day: addDays(today, 7 - weekday(today)) },
    { label: 'Next month', day: firstOfNextMonth(today) },
  ]
}
