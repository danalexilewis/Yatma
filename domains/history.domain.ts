import type { Change, Entry, Interval, Task, Workspace } from '../schema.ts'
export const historyDomain = {
  id: 'history',
  name: 'History',
  color: '#4A5260',
  x: 1180,
  y: 260,
  brief: 'What was just done, so it can be undone without losing what came after.',
  owns: ['listChanges', 'readLastChange', 'undoChanges'],
} as const

// How many changes are kept, so that they can be undone.
export const MOST_CHANGES = 20

type Row = Change['rows'][number]
type Table = Row['table']
type Fields = Record<string, unknown>
type Noted = { table: Table; id: string; before: Fields | null }
type Restore = { table: Table; id: string; fields: Fields | null }

// The newest change that hasn't been undone.
export function latest(changes: Change[]) {
  return changes.findLast((change) => change.undone === null)
}

function same(a: unknown, b: unknown) {
  return JSON.stringify(a) === JSON.stringify(b)
}

function find(records: Workspace, table: Table, id: string): Fields | undefined {
  const list: { id: string }[] = records[table]
  return list.find((record) => record.id === id)
}

function pick(from: Fields, names: string[]) {
  return Object.fromEntries(names.map((name) => [name, from[name]]))
}

function keyOf({ table, id }: { table: Table; id: string }) {
  return table + ' ' + id
}

// What an operation changed, from how each record was before it and how it is now. A record it
// changed twice counts once.
export function whatChanged(notes: Noted[], records: Workspace): Row[] {
  const first = new Map<string, Noted>()
  for (const note of notes) if (!first.has(keyOf(note))) first.set(keyOf(note), note)
  const rows: Row[] = []
  for (const { table, id, before } of first.values()) {
    const after = find(records, table, id) ?? null
    if (!before || !after) {
      if (before || after) rows.push({ table, id, before, after: structuredClone(after) })
      continue
    }
    const names = Object.keys(after).filter((name) => !same(before[name], after[name]))
    if (names.length > 0) rows.push({ table, id, before: pick(before, names), after: structuredClone(pick(after, names)) })
  }
  return rows
}

// What to call the thing an operation changed, from the record or records it gave back.
export function aboutResult(result: unknown) {
  if (Array.isArray(result)) {
    if (result.length === 1) return titleOf(result[0])
    return result.length + ' items'
  }
  return titleOf(result)
}

function titleOf(record: unknown) {
  if (typeof record !== 'object' || record === null) return ''
  if ('title' in record && typeof record.title === 'string') return record.title
  return ''
}

// The fields a change wrote. Making or deleting a record writes all of them.
function fieldsWritten({ before, after }: Row) {
  if (before && after) return Object.keys(after).filter((name) => !same(before[name], after[name]))
  return Object.keys({ ...before, ...after })
}

// Fields that only make sense together. If one has changed since, none of them goes back.
const together: Partial<Record<Table, string[][]>> = {
  tasks: [
    ['status', 'completed', 'actual', 'cancelReason'],
    ['scheduledDate', 'followUpOn', 'replied'],
  ],
}

// Lists of ids that gain and lose members, so two changes to one list never clash.
const idLists: Partial<Record<Table, string[]>> = { days: ['noBreakAfter', 'returned'] }

// Yatma sets these itself. They don't show that somebody has worked on a record. Choosing what is
// behind Focus sets `muted`, and turning the sound off later is no reason to keep that view.
const automatic = ['position', 'updated', 'muted']

// Fields that name another record, which has to be there.
const pointers: { table: Table; field: string; to: Table }[] = [
  { table: 'tasks', field: 'projectId', to: 'projects' },
  { table: 'entries', field: 'dayId', to: 'days' },
  { table: 'entries', field: 'taskId', to: 'tasks' },
  { table: 'intervals', field: 'entryId', to: 'entries' },
  { table: 'preferences', field: 'openingRoutineId', to: 'routines' },
]

// Tasks are looked at first, because an item in the stack follows its task.
const order: Table[] = ['projects', 'routines', 'tasks', 'days', 'entries', 'intervals', 'preferences']

export type UndoPlan = {
  restore: Restore[]
  // What stays as it is now, because somebody changed it later. Names, for a person to read.
  kept: string[]
}

// Works out how to undo one change without losing anything done after it. A field goes back
// only if nothing has written to it since.
export function planUndo(change: Change, changes: Change[], records: Workspace): UndoPlan {
  const later = changes.slice(changes.indexOf(change) + 1).filter((other) => other.undone === null)
  const written = new Map<string, Set<string>>()
  for (const other of later) {
    for (const row of other.rows) {
      const names = written.get(keyOf(row)) ?? new Set<string>()
      for (const name of fieldsWritten(row)) names.add(name)
      written.set(keyOf(row), names)
    }
  }

  const restore: Restore[] = []
  const kept = new Set<string>()
  // Tasks that stay done, or stay on their day. What they have in the stack stays too.
  const heldTasks = new Set<string>()
  const timed = timedSince(change, records.entries, records.intervals)
  if (timed) heldTasks.add(timed)

  const rows = change.rows.toSorted((a, b) => order.indexOf(a.table) - order.indexOf(b.table))
  for (const row of rows) {
    const { table, id, before, after } = row
    const now = find(records, table, id)
    const since = written.get(keyOf(row)) ?? new Set<string>()
    const moved = (name: string) => since.has(name) || !same(now?.[name], after?.[name])

    if (!before) {
      if (!now) continue
      const touched = Object.keys(after ?? {}).some((name) => !automatic.includes(name) && moved(name))
      if (touched || belongsToHeld(table, now, heldTasks) || workedSince(table, id, change, records.intervals)) {
        if (table === 'tasks') heldTasks.add(id)
        kept.add(nameOf(table, now))
      } else {
        restore.push({ table, id, fields: null })
      }
      continue
    }
    if (!after) {
      if (!now) restore.push({ table, id, fields: before })
      continue
    }
    if (!now) {
      kept.add(nameOf(table, { ...before, ...after }))
      continue
    }

    const fields: Fields = {}
    for (const name of fieldsWritten(row)) {
      if (idLists[table]?.includes(name)) {
        fields[name] = undoList(before[name] as string[], after[name] as string[], now[name] as string[])
        continue
      }
      const group = together[table]?.find((names) => names.includes(name)) ?? [name]
      let held = moved(name) || group.some((other) => since.has(other))
      if (table === 'tasks' && group.length > 1) {
        if (heldTasks.has(id)) held = true
        if (held) heldTasks.add(id)
      }
      if (table === 'entries' && name === 'status' && belongsToHeld(table, now, heldTasks)) held = true
      if (!held) fields[name] = before[name]
      else if (!automatic.includes(name)) kept.add(nameOf(table, now))
    }
    if (Object.keys(fields).length > 0) restore.push({ table, id, fields })
  }

  const plan = { restore: withTargets(keepOrder(change, restore), records), kept: [...kept].filter(Boolean) }
  if (plan.restore.length === 0 && plan.kept.length === 0 && change.rows.some((row) => find(records, row.table, row.id))) {
    plan.kept.push('the order')
  }
  return plan
}

// The task whose clock is running, if it was started after the change.
function timedSince(change: Change, entries: Entry[], intervals: Interval[]) {
  const running = intervals.find((interval) => interval.ended === null)
  if (!running || running.started <= change.at) return
  return entries.find((entry) => entry.id === running.entryId)?.taskId
}

function workedSince(table: Table, id: string, change: Change, intervals: Interval[]) {
  if (table !== 'entries') return false
  return intervals.some((interval) => interval.entryId === id && (interval.started > change.at || interval.corrected !== null))
}

function belongsToHeld(table: Table, record: Fields, heldTasks: Set<string>) {
  return table === 'entries' && typeof record.taskId === 'string' && heldTasks.has(record.taskId)
}

// Takes out what the change added, and puts back what it took out.
function undoList(before: string[], after: string[], now: string[]) {
  const stay = now.filter((id) => before.includes(id) || !after.includes(id))
  const back = before.filter((id) => !after.includes(id) && !now.includes(id))
  return [...stay, ...back]
}

// The order of the stack goes back as a whole or not at all, so items don't end up mixed.
function keepOrder(change: Change, restore: Restore[]) {
  const places = change.rows.filter((row) => row.table === 'entries' && row.before && row.after && 'position' in row.after)
  const whole = places.every((row) =>
    restore.some((item) => item.id === row.id && item.fields && 'position' in item.fields),
  )
  if (whole) return restore
  return restore.flatMap((item) => {
    if (item.table !== 'entries' || !item.fields || 'id' in item.fields) return [item]
    const { position, ...rest } = item.fields
    if (Object.keys(rest).length === 0) return []
    return [{ ...item, fields: rest }]
  })
}

// Drops anything that would leave one record pointing at another that isn't there.
function withTargets(restore: Restore[], records: Workspace): Restore[] {
  const isGone = (table: Table, id: string) => {
    const item = restore.find((other) => other.table === table && other.id === id)
    if (item) return item.fields === null
    return !find(records, table, id)
  }
  const isPointedAt = (table: Table, id: string) =>
    pointers.some(({ table: from, field, to }) => {
      if (to !== table) return false
      const list: { id: string }[] = records[from]
      return list.some((record) => {
        const change = restore.find((item) => item.table === from && item.id === record.id)
        if (change?.fields === null) return false
        const after: Fields = { ...record, ...change?.fields }
        // Time spent on an item that goes away goes with it.
        return from !== 'intervals' && after[field] === id
      })
    })
  const good = restore.flatMap((item) => {
    if (item.fields === null) {
      if (isPointedAt(item.table, item.id)) return []
      return [item]
    }
    const fields = { ...item.fields }
    for (const { table, field, to } of pointers) {
      const id = fields[field]
      if (table !== item.table || typeof id !== 'string' || !isGone(to, id)) continue
      // A whole record can't come back without the one it belongs to.
      if ('id' in fields) return []
      delete fields[field]
    }
    if (Object.keys(fields).length === 0) return []
    return [{ ...item, fields }]
  })
  // Dropping one may leave another without its target, so look again until nothing changes.
  if (same(good, restore)) return good
  return withTargets(good, records)
}

function nameOf(table: Table, record: Fields) {
  if (table === 'days') return 'today’s plan'
  if (table === 'preferences') return 'your settings'
  if (table === 'intervals') return 'the time you corrected'
  // A break Yatma put in comes and goes by itself.
  if (table === 'entries' && record.afterId !== null) return ''
  return String(record.title ?? '')
}

// Whether a change touched a task, or something of its in the stack.
export function touches(change: Change, task: Task, entries: Entry[]) {
  const items = entries.filter((entry) => entry.taskId === task.id).map((entry) => entry.id)
  return change.rows.some((row) => {
    if (row.table === 'tasks') return row.id === task.id
    if (row.table !== 'entries' || !items.includes(row.id)) return false
    // Moving other items changes this one's number, and nothing about it.
    return !row.before || !row.after || Object.keys(row.after).some((name) => name !== 'position')
  })
}
