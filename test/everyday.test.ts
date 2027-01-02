/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readAddress } from '../domains/projects.domain.ts'
import { readSaved } from '../saved.ts'
import { connect } from '../services/yatma.service.ts'
import { HOUR, MINUTE, now, start, today, tomorrow } from './helpers.ts'

// Finding tasks

test('tasks can be narrowed by day, due date and project', () => {
  const { service, at, add, addProject } = start()
  const garden = addProject('Garden')
  const days = { Today: today, Sunday: '2026-12-27', Monday: '2026-12-28', Later: '2027-01-04', Never: null }
  for (const [title, day] of Object.entries(days)) add(title, day)
  const find = (filters: object) =>
    service.listTasks({ today, show: 'open', ...filters }).map((row) => row.task.title)
  assert.deepEqual(find({ scheduled: 'today' }), ['Today'])
  assert.deepEqual(find({ scheduled: 'thisWeek' }), ['Today', 'Sunday'])
  assert.deepEqual(find({ scheduled: 'nextWeek' }), ['Monday'])
  assert.deepEqual(find({ scheduled: 'later' }), ['Later', 'Never'])

  const due = (title: string, dueDate: string) => {
    const taskId = add(title, null, garden)
    const fields = { title, notes: '', projectId: garden, priority: null, estimate: null, todos: [] }
    service.updateTask({ ...at(), taskId, ...fields, dueDate })
  }
  due('Late', '2026-12-22')
  due('Now', today)
  due('Soon', '2026-12-30')
  due('Far', '2026-12-31')
  assert.deepEqual(find({ due: 'overdue' }), ['Late'])
  assert.deepEqual(find({ due: 'today' }), ['Now'])
  assert.deepEqual(find({ due: 'upcoming' }), ['Soon'])
  assert.deepEqual(find({ due: 'undated', scheduled: 'later' }), ['Later', 'Never'])
  assert.equal(find({ projectId: garden }).length, 4)
  assert.equal(find({ projectId: null }).length, 5)
})

test('tasks can be put in order', () => {
  const { service, at, add } = start()
  const fields = { notes: '', projectId: null, estimate: null, todos: [] }
  const make = (title: string, priority: 'high' | 'low' | null, dueDate: string | null, day: string | null) => {
    const taskId = add(title, day)
    service.updateTask({ ...at(), taskId, title, ...fields, priority, dueDate })
    return taskId
  }
  const first = make('Low', 'low', null, null)
  make('High', 'high', '2027-01-01', tomorrow)
  make('Due', null, today, null)
  const order = (sort?: 'yours' | 'priority' | 'title' | 'scheduled' | 'due' | 'updated') =>
    service.listTasks({ today, show: 'open', sort }).map((row) => row.task.title)
  assert.deepEqual(order(), ['Low', 'High', 'Due'])
  assert.deepEqual(order('priority'), ['Due', 'High', 'Low'])
  assert.deepEqual(order('title'), ['Due', 'High', 'Low'])
  assert.deepEqual(order('scheduled'), ['High', 'Low', 'Due'])
  assert.deepEqual(order('due'), ['Due', 'High', 'Low'])
  service.sortTask({ ...at(), taskId: first, quadrant: 'eliminate' })
  assert.deepEqual(order('updated'), ['Low', 'Due', 'High'])
})

test('several tasks change together, or not at all', () => {
  const { data, service, at, add, addProject, stack, entryId, check } = start()
  const projectId = addProject('Garden')
  const taskIds = [add('A', null), add('B', null)]
  service.changeTasks({ ...at(), taskIds, projectId, day: today })
  assert.deepEqual(stack(), ['A', 'B'])
  assert.equal(data.tasks.every((task) => task.projectId === projectId && task.priority === null), true)
  service.completeTask({ ...at(), taskId: taskIds[1] })
  const before = structuredClone(data)
  assert.throws(() => service.changeTasks({ ...at(), taskIds, priority: 'high', day: tomorrow }), /Reopen “B”/)
  assert.throws(() => service.changeTasks({ ...at(), taskIds, projectId: 'nope' }), /no longer here/)
  assert.deepEqual(data, before)
  service.playEntry({ ...at(), entryId: entryId('A') })
  assert.throws(() => service.changeTasks({ ...at(), taskIds: [taskIds[0]], day: null }), /Pause “A”/)
  check()
})

// Deleting

test('a deleted task leaves every list, and comes back with its place, steps and time', () => {
  const { data, service, at, wait, add, addProject, stack, entryId, task, check } = start()
  const projectId = addProject('Garden')
  const taskId = add('Dig', today, projectId)
  const todos = [{ text: 'Find spade', done: true }]
  service.updateTask({ ...at(), taskId, title: 'Dig', notes: '', projectId, priority: 'high', estimate: 30, dueDate: null, todos })
  service.playEntry({ ...at(), entryId: entryId('Dig') })
  assert.throws(() => service.deleteTasks({ ...at(), taskIds: [taskId] }), /Pause “Dig”/)
  wait(10 * MINUTE)
  service.pauseEntry(at())

  service.deleteTasks({ ...at(), taskIds: [taskId] })
  assert.deepEqual(stack(), [])
  assert.equal(service.listTasks({ today, show: 'all' }).length, 0)
  assert.equal(service.listTasks({ today, show: 'deleted' }).length, 1)
  assert.deepEqual([service.viewProject({ today, projectId }).open, service.viewProject({ today, projectId }).health], [0, 'No tasks yet'])
  assert.equal(service.listSuggestions({ today }).length, 0)
  assert.throws(() => service.scheduleTask({ ...at(), taskId, day: tomorrow }), /Bring it back first/)
  assert.throws(() => service.deleteTasks({ ...at(), taskIds: [taskId] }), /Bring it back first/)
  // Its code is never given to another task.
  assert.equal(task(add('Plant', null, projectId)).code, 'GAR-002')

  service.restoreTasks({ ...at(), taskIds: [taskId] })
  assert.deepEqual(stack(), ['Dig'])
  assert.deepEqual(task(taskId).todos, todos)
  assert.equal(service.viewDay(at()).stack[0].worked >= 10 * MINUTE, true)
  assert.equal(data.entries.filter((entry) => entry.taskId === taskId).length, 1)
  assert.throws(() => service.restoreTasks({ ...at(), taskIds: [taskId] }), /hasn’t been deleted/)
  check()
})

test('a finished task that is deleted takes its finished item along, and comes back finished', () => {
  const { service, at, add, task } = start()
  const taskId = add('A')
  service.completeTask({ ...at(), taskId, actual: 5 })
  service.deleteTasks({ ...at(), taskIds: [taskId] })
  assert.equal(service.viewDay(at()).finished.length, 0)
  service.restoreTasks({ ...at(), taskIds: [taskId] })
  assert.equal(service.viewDay(at()).finished.length, 1)
  assert.deepEqual([task(taskId).status, task(taskId).actual], ['done', 5])
})

test('a deleted task that was carried over doesn’t turn up tomorrow', () => {
  const { service, at, add, entryId } = start()
  const taskId = add('A')
  service.deferEntry({ ...at(), entryId: entryId('A'), day: tomorrow })
  service.deleteTasks({ ...at(), taskIds: [taskId] })
  const next = { now: now + 24 * HOUR, today: tomorrow }
  service.openDay(next)
  assert.equal(service.viewDay(next).stack.length, 0)
})

// Placing

test('an item goes just before another, or to the end', () => {
  const { service, at, add, stack, entryId } = start()
  for (const title of ['A', 'B', 'C']) add(title)
  service.placeEntry({ ...at(), entryId: entryId('C'), before: entryId('B') })
  assert.deepEqual(stack(), ['A', 'C', 'B'])
  service.placeEntry({ ...at(), entryId: entryId('A'), before: null })
  assert.deepEqual(stack(), ['C', 'B', 'A'])
  assert.throws(() => service.placeEntry({ ...at(), entryId: entryId('A'), before: 'nope' }), /stack has changed/)
  const taskId = add('D', null)
  service.addToDay({ ...at(), taskId, place: 'end', before: entryId('B') })
  assert.deepEqual(stack(), ['C', 'D', 'B', 'A'])
})

test('suggestions keep the order you give them, and new ones find their own place', () => {
  const { service, at, add, stack } = start()
  const [a, b, c] = ['A', 'B', 'C'].map((title) => add(title, null))
  service.changeTasks({ ...at(), taskIds: [a, b, c], priority: 'medium' })
  const list = () => service.listSuggestions({ today }).map((item) => item.task.title).join('')
  assert.equal(list(), 'ABC')
  service.suggestTask({ ...at(), taskId: c, before: a })
  assert.equal(list(), 'CAB')
  const d = add('D', null)
  service.changeTasks({ ...at(), taskIds: [d], priority: 'high' })
  assert.equal(list(), 'DCAB')

  // One in today leaves it for the suggestions.
  add('E')
  const e = service.viewDay(at()).stack[0].entry
  service.suggestTask({ ...at(), taskId: e.taskId!, before: a })
  assert.deepEqual(stack(), [])
  assert.equal(list(), 'DCEAB')

  // An answer counts for more than the place it was given.
  service.waitForReply({ ...at(), taskId: b, day: tomorrow })
  service.replyReceived({ ...at(), taskId: b })
  assert.equal(list()[0], 'B')
})

// Time

test('time can be corrected while it is stopped, and set back', () => {
  const { service, at, wait, add, entryId, check } = start()
  const taskId = add('A')
  service.playEntry({ ...at(), entryId: entryId('A') })
  wait(20 * MINUTE)
  const list = () => service.listTime({ ...at(), taskId })
  const intervalId = list()[0].interval.id
  assert.throws(() => service.correctTime({ ...at(), intervalId, minutes: 5 }), /Pause before/)
  service.pauseEntry(at())
  service.correctTime({ ...at(), intervalId, minutes: 5 })
  assert.equal(service.viewTask({ ...at(), taskId }).worked, 5 * MINUTE)
  assert.equal(service.viewDay(at()).stack[0].left, 25 * MINUTE)
  service.correctTime({ ...at(), intervalId, minutes: null })
  assert.equal(list()[0].lasted > 20 * MINUTE, true)
  assert.throws(() => service.reportTime({ ...at(), taskId, minutes: 5 }), /Finish this task/)
  service.completeTask({ ...at(), taskId })
  assert.equal(service.reportTime({ ...at(), taskId, minutes: 5 }).actual, 5)
  assert.equal(service.reportTime({ ...at(), taskId, minutes: null }).actual, null)
  check()
})

// Projects

test('an address is read the way people type it', () => {
  assert.equal(readAddress('example.com/plans'), 'https://example.com/plans')
  assert.equal(readAddress(' HTTP://Example.com '), 'http://example.com/')
  for (const text of ['', 'plans', 'javascript:alert(1)', 'https://me:secret@example.com', 'https://a b.com']) {
    assert.equal(readAddress(text), undefined, text)
  }
})

test('bookmarks are kept once each, up to thirty', () => {
  const { data, service, at, addProject, undo, last } = start()
  const projectId = addProject('Garden')
  const save = (title: string, url: string) => service.saveBookmark({ ...at(), projectId, title, url }).bookmarks
  assert.deepEqual(save('', 'example.com'), [{ title: 'example.com', url: 'https://example.com/' }])
  assert.deepEqual(save('Plans', 'https://example.com'), [{ title: 'Plans', url: 'https://example.com/' }])
  assert.throws(() => save('', 'plans'), /web address/)
  for (let i = 1; i < 30; i++) save('', 'example.com/' + i)
  assert.throws(() => save('', 'example.com/more'), /30 bookmarks/)
  assert.equal(save('Still fine', 'example.com/3').length, 30)
  service.removeBookmark({ ...at(), projectId, url: 'https://example.com/' })
  assert.equal(data.projects[0].bookmarks.length, 29)
  undo(last())
  assert.equal(data.projects[0].bookmarks.length, 30)
})

test('a picture stays when the rest is saved without it', () => {
  const { service, at, add } = start()
  const taskId = add('A')
  const fields = { title: 'A', notes: '', projectId: null, priority: null, estimate: null, dueDate: null, todos: [] }
  const picture = 'https://example.com/a.jpg'
  service.updateTask({ ...at(), taskId, ...fields, picture })
  assert.equal(service.updateTask({ ...at(), taskId, ...fields, notes: 'New' }).picture, picture)
  assert.equal(service.updateTask({ ...at(), taskId, ...fields, picture: null }).picture, null)
  assert.throws(() => service.updateTask({ ...at(), taskId, ...fields, picture: 'http://example.com/a.jpg' }))
})

// Saved work

// A workspace that version 1.0.0 saved, after twelve changes and with a clock running.
const saved = readFileSync(new URL('./workspace-1.0.0.json', import.meta.url), 'utf8')

test('a workspace saved by 1.0.0 opens with nothing lost', () => {
  const old = JSON.parse(saved)
  const data = readSaved(saved)
  for (const table of ['projects', 'tasks', 'days', 'entries', 'intervals', 'routines', 'preferences'] as const) {
    assert.equal(data[table].length, old[table].length)
    old[table].forEach((record: Record<string, unknown>, i: number) => {
      const row: Record<string, unknown> = data[table][i]
      for (const name of Object.keys(record)) assert.deepEqual(row[name], record[name], table + ' ' + name)
    })
  }
  assert.equal(data.changes.length, old.changes.length)
  // Reading what this version saves changes nothing.
  assert.deepEqual(readSaved(JSON.stringify(data)), data)
})

test('every change a 1.0.0 workspace remembers can still be undone', () => {
  const data = readSaved(saved)
  const service = connect(data)
  const when = { now: now + HOUR, today }
  assert.equal(service.viewDay(when).stack[0].entry.title, 'Pay for the stall')
  const labels = service.listChanges({}).map((change) => change.label)
  for (const label of labels) {
    const change = service.readLastChange({})!
    assert.equal(change.label, label)
    service.undoChanges({ ...when, changeIds: [change.id] })
    readSaved(JSON.stringify(data))
  }
  assert.equal(service.readLastChange({}), null)
})

// A workspace that version 1.1.0 saved: twenty changes, one of them undone, with a clock running.
const saved11 = readFileSync(new URL('./workspace-1.1.0.json', import.meta.url), 'utf8')

test('a workspace saved by 1.1.0 opens with nothing lost, and the sound off', () => {
  const old = JSON.parse(saved11)
  const data = readSaved(saved11)
  // Fields added since come in at their defaults, and everything else is as it was.
  const [{ volume, muted, timeUpNotice, reviewAt, ...preferences }] = data.preferences
  const entries = data.entries.map(({ pinnedAt, ...entry }) => entry)
  assert.deepEqual({ ...data, entries, preferences: [preferences] }, old)
  assert.deepEqual([timeUpNotice, reviewAt, data.entries.some((entry) => entry.pinnedAt !== null)], [false, null, false])
  // Rain was only a view then, so it must not start to make a sound by itself.
  assert.deepEqual([preferences.scene, volume, muted], ['rain', 0.5, true])
  assert.deepEqual(readSaved(JSON.stringify(data)), data)
})

test('what a 1.1.0 workspace remembers can still be undone', () => {
  const data = readSaved(saved11)
  const service = connect(data)
  const when = { now: now + HOUR, today }
  const waiting = service.listChanges({}).filter((change) => change.undone === null)
  assert.equal(waiting.length, 19)
  // The oldest added a task that has been worked on since, so it stays. That was so in 1.1.0 too.
  const oldest = waiting.pop()!
  for (const { id } of waiting) {
    service.undoChanges({ ...when, changeIds: [id] })
    readSaved(JSON.stringify(data))
  }
  assert.throws(() => service.undoChanges({ ...when, changeIds: [oldest.id] }), /Changed since: Book the pitch/)
  assert.equal(service.readPreferences({}).scene, 'quiet')
})
