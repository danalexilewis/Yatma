/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addDays, presets } from '../calendar.ts'
import { connect } from '../services/yatma.service.ts'
import { emptyWorkspace, workspace as workspaceSchema } from '../schema.ts'
import { sampleWorkspace } from '../sample.ts'

const MINUTE = 60 * 1000
const HOUR = 60 * MINUTE
// A Wednesday.
const today = '2026-12-23'
const tomorrow = '2026-12-24'
const now = Date.UTC(2026, 11, 23, 9)
const at = { now, today }

// An open day with nothing in it.
function start() {
  const data = emptyWorkspace()
  const service = connect(data)
  service.openDay(at)
  const stack = (when = at) => service.viewDay(when).stack.map((item) => item.entry.title)
  const entry = (title: string) => {
    const found = service.viewDay(at).stack.find((item) => item.entry.title === title)
    if (!found) throw Error('No ' + title + ' in the stack')
    return found.entry
  }
  const add = (title: string, estimate = 30) => service.addTask({ ...at, title, estimate, scheduledDate: today })
  // What has been stored must always be valid.
  const check = () => assert.doesNotThrow(() => workspaceSchema.parse(data))
  return { data, service, stack, entry, add, check }
}

// Tasks

test('a task gets the next code of its project', () => {
  const { service } = start()
  const project = service.addProject({ ...at, title: 'Garden studio', color: '#0B6D3C', targetDate: null, description: '' })
  const other = service.addProject({ ...at, title: 'Garage', color: '#0B6D3C', targetDate: null, description: '' })
  assert.deepEqual([project.prefix, other.prefix], ['GAR', 'GARA'])
  const codes = [project.id, project.id, other.id, null].map(
    (projectId) => service.addTask({ ...at, title: 'Do it', projectId }).code,
  )
  assert.deepEqual(codes, ['GAR-001', 'GAR-002', 'GARA-001', 'TSK-001'])
  assert.throws(() => service.addTask({ ...at, title: 'Lost', projectId: 'nope' }), /no longer here/)
  assert.throws(() => service.addProject({ ...at, title: 'garage', color: '#0B6D3C', targetDate: null, description: '' }), /already a project/)
})

test('sorting a task lifts it above less pressing ones', () => {
  const { service } = start()
  const [a, b, c, d] = ['A', 'B', 'C', 'D'].map((title) => service.addTask({ ...at, title }).id)
  const order = () => service.listTasks({ today, show: 'open' }).map((row) => row.task.title).join('')
  service.sortTask({ ...at, taskId: c, quadrant: 'schedule' })
  assert.equal(order(), 'CABD')
  service.sortTask({ ...at, taskId: d, quadrant: 'do' })
  assert.equal(order(), 'DCAB')
  service.sortTask({ ...at, taskId: b, quadrant: 'do' })
  assert.equal(order(), 'DBCA')
  service.sortTask({ ...at, taskId: d, quadrant: null })
  assert.equal(order(), 'BCAD')
  service.completeTask({ ...at, taskId: a })
  assert.throws(() => service.sortTask({ ...at, taskId: a, quadrant: 'do' }), /Reopen this task/)
})

test('giving a task a day ends its wait, and waiting takes it off its day', () => {
  const { service, stack, add } = start()
  const { id: taskId } = add('Ask the plumber')
  const waiting = service.waitForReply({ ...at, taskId, day: tomorrow })
  assert.deepEqual([waiting.scheduledDate, waiting.followUpOn], [null, tomorrow])
  assert.deepEqual(stack(), [])
  assert.equal(service.listTasks({ today, show: 'waiting' }).length, 1)
  assert.throws(() => service.waitForReply({ ...at, taskId, day: today }), /later day/)
  assert.equal(service.scheduleTask({ ...at, taskId, day: today }).followUpOn, null)
  assert.deepEqual(stack(), ['Ask the plumber'])
  assert.throws(() => service.replyReceived({ ...at, taskId }), /isn’t waiting/)
  assert.throws(() => service.scheduleTask({ ...at, taskId, day: '2026-12-01' }), /today or a later day/)
})

test('finishing and reopening a task follow it into the stack', () => {
  const { service, stack, add, check } = start()
  const { id: taskId } = add('Write')
  assert.equal(service.completeTask({ ...at, taskId, actual: 42 }).actual, 42)
  assert.deepEqual(stack(), [])
  assert.equal(service.viewDay(at).finished.length, 1)
  const open = service.reopenTask({ ...at, taskId })
  assert.deepEqual([open.actual, open.completed, open.status], [null, null, 'todo'])
  assert.deepEqual(stack(), ['Write'])
  service.cancelTask({ ...at, taskId, reason: 'Not needed' })
  assert.deepEqual(stack(), [])
  assert.throws(() => service.cancelTask({ ...at, taskId }), /already closed/)
  check()
})

test('editing a task renames it in the stack', () => {
  const { service, stack, add } = start()
  const { id: taskId } = add('Rite')
  service.updateTask({
    ...at,
    taskId,
    title: 'Write',
    notes: '',
    projectId: null,
    priority: 'high',
    estimate: 20,
    dueDate: null,
    todos: [{ text: 'Sharpen pencil', done: false }],
  })
  assert.deepEqual(stack(), ['Write'])
  const view = service.viewTask({ ...at, taskId })
  assert.deepEqual([view.task.priority, view.inToday, view.running], ['high', true, false])
})

test('search matches the start of any word', () => {
  const service = connect(sampleWorkspace(today, now))
  const find = (query: string) => service.listTasks({ today, show: 'open', query }).map((row) => row.task.id)
  assert.deepEqual(find('dent'), ['dentist'])
  assert.deepEqual(find('gar 003'), ['heater'])
  assert.deepEqual(find('entist'), [])
})

// Projects

test('a project’s health comes from its dates and open tasks', () => {
  const { service } = start()
  const fields = { title: 'Fair', color: '#0B6D3C', description: '' }
  const project = service.addProject({ ...at, ...fields, targetDate: null })
  const health = () => service.viewProject({ today, projectId: project.id }).health
  const aim = (targetDate: string | null) =>
    service.updateProject({ ...at, ...fields, projectId: project.id, targetDate, archived: false })
  assert.equal(health(), 'No tasks yet')
  const task = service.addTask({ ...at, title: 'Book', projectId: project.id })
  assert.equal(health(), 'Needs dates')
  aim(addDays(today, 30))
  assert.equal(health(), 'On track')
  aim(addDays(today, 7))
  assert.equal(health(), 'Due soon')
  aim(addDays(today, -1))
  assert.equal(health(), 'Needs attention')
  service.completeTask({ ...at, taskId: task.id })
  assert.equal(health(), 'Complete')
  service.updateProject({ ...at, ...fields, projectId: project.id, targetDate: null, archived: true })
  assert.equal(service.listProjects({ today }).length, 0)
  assert.equal(service.listProjects({ today, archived: true }).length, 1)
})

// Today

test('a day opens once, with preparation first and yesterday’s work next', () => {
  const data = sampleWorkspace(today, now)
  const service = connect(data)
  service.openDay(at)
  service.openDay(at)
  const titles = service.viewDay(at).stack.map((item) => item.entry.title)
  assert.deepEqual(titles, [
    'Mindfulness',
    'Reprioritise',
    'Clear email',
    'Open Focus and press play',
    'Compare three quotes for insulation',
    'Break',
    'Write labels for the tomato seedlings',
  ])

  const entryId = service.viewDay(at).stack[6].entry.id
  service.deferEntry({ ...at, entryId, day: tomorrow })
  const next = { now: now + 24 * HOUR, today: tomorrow }
  service.openDay(next)
  assert.deepEqual(
    service.viewDay(next).stack.map((item) => item.entry.title).slice(0, 4),
    ['Mindfulness', 'Reprioritise', 'Write labels for the tomato seedlings', 'Clear email'],
  )
  workspaceSchema.parse(data)
})

test('a break follows every two hours of work, but never ends the day', () => {
  const { service, stack, entry, add } = start()
  add('A', 60)
  add('B', 60)
  assert.deepEqual(stack(), ['A', 'B'])
  add('C', 60)
  assert.deepEqual(stack(), ['A', 'B', 'Break', 'C'])
  // Taken away, it stays away.
  service.removeEntry({ ...at, entryId: entry('Break').id })
  assert.deepEqual(stack(), ['A', 'B', 'C'])
  // Another order puts it somewhere else.
  service.moveEntry({ ...at, entryId: entry('C').id, to: 'top' })
  assert.deepEqual(stack(), ['C', 'A', 'Break', 'B'])
  // Changing it makes it yours, so it no longer moves by itself.
  service.resizeEntry({ ...at, entryId: entry('Break').id, minutes: 15 })
  service.moveEntry({ ...at, entryId: entry('B').id, to: 'top' })
  assert.deepEqual(stack(), ['B', 'C', 'Break', 'A', 'Break'])
  service.updatePreferences({ ...at, automaticBreaks: false })
  assert.deepEqual(stack(), ['B', 'C', 'A', 'Break'])
  assert.equal(entry('Break').minutes, 15)
})

test('adding to today puts a task at the top, next or at the end', () => {
  const { service, stack, entry, add } = start()
  service.updatePreferences({ ...at, automaticBreaks: false })
  add('A')
  add('B')
  const later = (title: string) => service.addTask({ ...at, title }).id
  service.addToDay({ ...at, taskId: later('End'), place: 'end' })
  service.addToDay({ ...at, taskId: later('Now'), place: 'now' })
  assert.deepEqual(stack(), ['Now', 'A', 'B', 'End'])
  service.playEntry({ ...at, entryId: entry('A').id })
  service.addToDay({ ...at, taskId: later('Next'), place: 'next' })
  assert.deepEqual(stack(), ['A', 'Next', 'Now', 'B', 'End'])
  assert.throws(() => service.addToDay({ now, today: tomorrow, taskId: later('X'), place: 'end' }), /Open today first/)
})

test('an activity can be added, moved and taken off', () => {
  const { service, stack, entry, add } = start()
  add('A')
  service.addEntry({ ...at, kind: 'activity', title: 'Lunch', minutes: 40 })
  assert.deepEqual(stack(), ['A', 'Lunch'])
  service.moveEntry({ ...at, entryId: entry('Lunch').id, to: 'up' })
  assert.deepEqual(stack(), ['Lunch', 'A'])
  service.moveEntry({ ...at, entryId: entry('Lunch').id, to: 'down' })
  service.removeEntry({ ...at, entryId: entry('Lunch').id })
  assert.deepEqual(stack(), ['A'])
  assert.throws(() => service.moveEntry({ ...at, entryId: 'nope', to: 'up' }), /no longer in the stack/)
})

test('a task taken off today comes back as a suggestion', () => {
  const { service, stack, entry, add } = start()
  add('A')
  service.removeEntry({ ...at, entryId: entry('A').id })
  assert.deepEqual(stack(), [])
  assert.deepEqual(service.listSuggestions({ today }).map((item) => [item.task.title, item.why]), [['A', 'returned']])
})

test('moving to tomorrow keeps only the time that is left', () => {
  const { service, stack, entry, add, check } = start()
  add('A', 30)
  const entryId = entry('A').id
  service.playEntry({ ...at, entryId })
  assert.throws(() => service.deferEntry({ ...at, entryId, day: tomorrow }), /Pause this task/)
  assert.throws(() => service.removeEntry({ ...at, entryId }), /Pause this item/)
  const later = { now: now + 12 * MINUTE, today }
  service.pauseEntry(later)
  assert.throws(() => service.deferEntry({ ...later, entryId, day: today }), /later day/)
  service.deferEntry({ ...later, entryId, day: tomorrow })
  assert.deepEqual(stack(), [])
  const next = { now: now + 24 * HOUR, today: tomorrow }
  service.openDay(next)
  assert.equal(service.viewDay(next).stack[0].entry.minutes, 18)
  check()
})

test('doing something later sends it to the bottom, with more time if it ran out', () => {
  const { service, stack, entry, add } = start()
  add('A', 10)
  add('B', 10)
  const entryId = entry('A').id
  service.playEntry({ ...at, entryId })
  const later = { now: now + 20 * MINUTE, today }
  assert.throws(() => service.laterEntry({ ...later, entryId }), /time has run out/)
  assert.equal(service.viewDay(later).running, entryId)
  assert.equal(service.laterEntry({ ...later, entryId, minutes: 15 }).minutes, 35)
  assert.deepEqual(stack(), ['B', 'A'])
  assert.equal(service.viewDay(later).running, null)
})

// Focus

test('starting something else brings it to the top and keeps what was running next', () => {
  const { data, service, stack, entry, add } = start()
  for (const title of ['A', 'B', 'C']) add(title)
  service.playEntry({ ...at, entryId: entry('A').id })
  service.playEntry({ now: now + 5 * MINUTE, today, entryId: entry('C').id })
  assert.deepEqual(stack(), ['C', 'A', 'B'])
  assert.equal(data.intervals.filter((interval) => interval.ended === null).length, 1)
  const view = service.viewDay({ now: now + 8 * MINUTE, today })
  assert.deepEqual(view.stack.map((item) => item.worked / MINUTE), [3, 5, 0])
  assert.equal(data.tasks.find((task) => task.title === 'C')?.status, 'in_progress')
  // The times add up what is left, not what was given.
  assert.equal(view.stack[2].starts, now + (8 + 27 + 25) * MINUTE)
})

test('finishing an item finishes its task and stops the clock', () => {
  const { data, service, entry, add, check } = start()
  add('A')
  const entryId = entry('A').id
  service.playEntry({ ...at, entryId })
  service.finishEntry({ now: now + 9 * MINUTE, today, entryId, actual: 12 })
  assert.deepEqual([data.tasks[0].status, data.tasks[0].actual], ['done', 12])
  assert.equal(data.intervals[0].ended, now + 9 * MINUTE)
  assert.throws(() => service.pauseEntry(at), /Nothing is running/)
  assert.throws(() => service.finishEntry({ ...at, entryId }), /no longer in the stack/)
  check()
})

test('a break starts at once, with the work waiting below it', () => {
  const { service, stack, entry, add } = start()
  add('A')
  service.playEntry({ ...at, entryId: entry('A').id })
  const pause = service.takeBreak({ now: now + MINUTE, today, minutes: 7 })
  assert.deepEqual(stack(), ['Break', 'A'])
  assert.equal(service.viewDay(at).running, pause.id)
  service.finishEntry({ now: now + 8 * MINUTE, today, entryId: pause.id })
  assert.deepEqual(stack(), ['A'])
})

test('a clock left on overnight stops when its time was up', () => {
  const { data, service, entry, add } = start()
  add('A', 30)
  service.playEntry({ ...at, entryId: entry('A').id })
  service.openDay({ now: now + 24 * HOUR, today: tomorrow })
  assert.equal(data.intervals[0].ended, now + 30 * MINUTE)
})

// Review

test('suggestions come in order, and leave out what is not ready', () => {
  const data = sampleWorkspace(today, now)
  const service = connect(data)
  service.openDay(at)
  const list = () => service.listSuggestions({ today }).map((item) => item.task.id + ' ' + item.why)
  assert.deepEqual(list(), ['electrician followUp', 'stall carryover', 'heater priority', 'dentist priority'])
  service.replyReceived({ ...at, taskId: 'electrician' })
  assert.equal(list()[0], 'electrician reply')
  service.waitForReply({ ...at, taskId: 'heater', day: tomorrow })
  service.scheduleTask({ ...at, taskId: 'dentist', day: tomorrow })
  assert.deepEqual(list(), ['electrician reply', 'stall carryover'])
})

test('the load counts tasks against the time there is', () => {
  const { service, add } = start()
  add('A', 50)
  service.addEntry({ ...at, kind: 'activity', title: 'Lunch', minutes: 40 })
  service.setBudget({ ...at, minutes: 45 })
  assert.deepEqual(service.viewDay(at).load, { planned: 50, budget: 45, left: -5 })
  assert.equal(service.finishReview(at).reviewed, true)
  assert.throws(() => service.setBudget({ now, today: tomorrow, minutes: 1 }), /Open today first/)
})

// Routines

test('a routine can be saved, added to a day and removed', () => {
  const { service, stack, add, check } = start()
  add('A')
  const items = [
    { kind: 'activity' as const, title: 'Stretch', minutes: 5, preparation: true },
    { kind: 'activity' as const, title: 'Water plants', minutes: 5, preparation: false },
  ]
  const routine = service.saveRoutine({ ...at, title: 'Morning', items })
  assert.throws(() => service.saveRoutine({ ...at, title: 'morning', items }), /already a routine/)
  assert.equal(service.loadRoutine({ ...at, routineId: routine.id }).length, 2)
  assert.deepEqual(stack(), ['Stretch', 'A', 'Water plants'])
  service.updatePreferences({ ...at, openingRoutineId: routine.id })
  service.saveRoutine({ ...at, routineId: routine.id, title: 'Early', items })
  assert.equal(service.listRoutines({})[0].title, 'Early')
  service.removeRoutine({ ...at, routineId: routine.id })
  assert.equal(service.readPreferences({}).openingRoutineId, null)
  assert.throws(() => service.updatePreferences({ ...at, openingRoutineId: routine.id }), /no longer here/)
  check()
})

// History

test('undo puts everything back, one change at a time', () => {
  const { data, service, stack, entry, add, check } = start()
  add('A', 60)
  add('B', 60)
  add('C', 60)
  const before = structuredClone({ tasks: data.tasks, entries: data.entries, days: data.days })
  const entryId = entry('A').id
  service.deferEntry({ ...at, entryId, day: tomorrow })
  const change = service.readLastChange({})!
  assert.equal(change.label, 'Move to another day')
  assert.equal(change.about, 'A')
  service.undoChanges({ ...at, changeIds: [change.id] })
  const sorted = (rows: { id: string }[]) => rows.toSorted((a, b) => a.id.localeCompare(b.id))
  assert.deepEqual(sorted(data.tasks), sorted(before.tasks))
  assert.deepEqual(sorted(data.entries), sorted(before.entries))
  assert.deepEqual(data.days, before.days)
  assert.throws(() => service.undoChanges({ ...at, changeIds: [change.id] }), /no longer be undone/)
  service.undoChanges({ ...at, changeIds: [service.readLastChange({})!.id] })
  assert.deepEqual(stack(), ['A', 'B'])
  check()
})

test('undoing something that is running stops its clock first', () => {
  const { data, service, stack, check } = start()
  service.takeBreak(at)
  service.undoChanges({ ...at, changeIds: [service.readLastChange({})!.id] })
  assert.deepEqual(stack(), [])
  assert.equal(data.intervals.length, 0)
  check()
})

test('a request that is refused changes nothing', () => {
  const { data, service, add } = start()
  add('A')
  const before = structuredClone(data)
  assert.throws(() => service.updateTask({ ...at, taskId: data.tasks[0].id, title: 'B', notes: '', projectId: 'nope', priority: null, estimate: null, dueDate: null, todos: [] }))
  assert.throws(() => service.completeTask({ ...at, taskId: 'nope' }))
  assert.deepEqual(data, before)
})

test('only the last twenty changes are kept, and a new day clears them', () => {
  const { data, service, add } = start()
  for (let i = 0; i < 25; i++) add('Task ' + i)
  assert.equal(data.changes.length, 20)
  service.openDay({ now: now + 24 * HOUR, today: tomorrow })
  assert.equal(service.readLastChange({}), null)
})

// Dates and the sample

test('the quick dates are where a calendar has them', () => {
  assert.deepEqual(presets(today).map((preset) => preset.day), [
    today,
    tomorrow,
    '2026-12-27',
    '2026-12-28',
    '2027-01-01',
  ])
})

test('the sample workspace is valid', () => {
  assert.doesNotThrow(() => workspaceSchema.parse(sampleWorkspace(today, now)))
})
