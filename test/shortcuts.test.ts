/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readDump } from '../capture.ts'
import { readTime } from '../format.ts'
import { noticesFor, underWay } from '../notices.ts'
import { MINUTE, start, today, tomorrow } from './helpers.ts'

// Closing the day

test('the rest of the day moves to tomorrow with the time it has left, and one undo brings it back', () => {
  const { service, at, wait, add, stack, entryId, undo, last, check } = start()
  add('A')
  add('B')
  service.addEntry({ ...at(), kind: 'activity', title: 'Email', minutes: 15 })
  service.playEntry({ ...at(), entryId: entryId('A') })
  wait(10 * MINUTE)
  assert.deepEqual(service.deferRest(at()).map((task) => task.title), ['A', 'B'])
  assert.deepEqual(stack(), [])
  const carried = service.viewDay({ ...at(), today: tomorrow }).stack
  assert.deepEqual(carried.map(({ entry }) => [entry.title, entry.minutes]), [['A', 20], ['B', 30]])
  assert.throws(() => service.deferRest(at()), /No task is left/)
  undo(last())
  assert.deepEqual(stack(), ['A', 'B', 'Email'])
  check()
})

// Writing several things at once

test('several tasks arrive together, pinned ones at their time, and leave with one undo', () => {
  const { service, at, stack, undo, last, check } = start()
  const pinnedAt = at().now + 60 * MINUTE
  const added = service.addMany({
    ...at(),
    items: [
      { title: 'Ring Sam', scheduledDate: today, estimate: 10, pinnedAt },
      { title: 'Order soil', scheduledDate: today },
      { title: 'Book a van', scheduledDate: tomorrow, pinnedAt },
      { title: 'Paint' },
    ],
  })
  assert.equal(new Set(added.map((task) => task.code)).size, 4)
  assert.deepEqual(stack(), ['Order soil', 'Ring Sam'])
  assert.equal(service.viewDay(at()).stack[1].entry.pinnedAt, pinnedAt)
  assert.throws(() => service.addMany({ ...at(), items: [] }))
  undo(last())
  assert.deepEqual(service.listTasks({ today, show: 'all' }), [])
  check()
})

test('a line says how long, which day and what time, and keeps its other words', () => {
  const read = (line: string) => readDump(line, today)[0]
  const plain = { minutes: null, day: null, time: null }
  assert.deepEqual(read('call mum tomorrow at 2pm for 20 min'), { title: 'Call mum', minutes: 20, day: tomorrow, time: 14 * 60 })
  assert.deepEqual(read('- Fix the gate 1h 30'), { ...plain, title: 'Fix the gate', minutes: 90 })
  assert.deepEqual(read('Standup 9:15am'), { ...plain, title: 'Standup', time: 9 * 60 + 15 })
  assert.deepEqual(read('Pick up kids at 3'), { ...plain, title: 'Pick up kids', time: 15 * 60 })
  // `today` is a Wednesday.
  assert.deepEqual(read('Friday: pay the rent'), { ...plain, title: 'Pay the rent', day: '2026-12-25' })
  assert.deepEqual(read('Bins on Wednesday'), { ...plain, title: 'Bins', day: '2026-12-30' })
  assert.deepEqual(read('Write tomorrow’s first task'), { ...plain, title: 'Write tomorrow’s first task' })
  assert.deepEqual(read('Look at 3 quotes'), { ...plain, title: 'Look at 3 quotes' })
  assert.deepEqual(readDump('one\n\n2. two; [ ] three\n   \n', today).map((item) => item.title), ['One', 'Two', 'Three'])
})

test('times are read the ways people write them', () => {
  const read = ['14:00', '2pm', '2.30 pm', '1430', '9', '12am', '12pm', '02:00', '3'].map(readTime)
  assert.deepEqual(read, [840, 840, 870, 870, 540, 0, 720, 120, 900])
  assert.deepEqual(['', 'soon', '25:00', '13pm', '9:75'].map(readTime), Array(5).fill(undefined))
})

// Steps and reminders

test('a step can be ticked on its own, and one that has gone is refused', () => {
  const { service, at, add, task, check } = start()
  const taskId = add('Pack')
  const fields = { title: 'Pack', notes: 'Bring both', projectId: null, priority: null, estimate: 30, dueDate: null }
  service.updateTask({ ...at(), taskId, ...fields, todos: [{ text: 'Tent', done: false }, { text: 'Stove', done: false }] })
  service.tickStep({ ...at(), taskId, place: 1, done: true })
  assert.deepEqual(task(taskId).todos.map((step) => step.done), [false, true])
  assert.equal(task(taskId).notes, 'Bring both')
  assert.throws(() => service.tickStep({ ...at(), taskId, place: 2, done: true }), /no longer there/)
  check()
})

test('reminders follow the running item and the chosen time, and stay off until asked for', () => {
  const { service, at, add, entryId, last } = start()
  add('A')
  add('B')
  service.playEntry({ ...at(), entryId: entryId('A') })
  const notices = () => {
    const when = at()
    return { when, list: noticesFor(service.viewDay(when), service.readPreferences({}), when.now) }
  }
  assert.deepEqual(notices().list, [])
  const before = last()
  service.setNotices({ ...at(), timeUpNotice: true, reviewAt: 17 * 60 })
  service.setNotices({ ...at(), reviewAt: 18 * 60 })
  // Settings for this device aren't something to undo.
  assert.equal(last(), before)
  const { when, list } = notices()
  const running = underWay(service.viewDay(when), when.now)!
  assert.equal(running.next, 'B')
  assert.equal(running.endsAt - running.startedAt, 30 * MINUTE)
  assert.deepEqual(list.map((notice) => notice.id), ['time-up', 'review'])
  assert.deepEqual(list[1], { id: 'review', title: 'Review the day', body: 'Fit what’s left to the time you have.', daily: 1080 })
  service.pauseEntry(at())
  assert.deepEqual(notices().list.map((notice) => notice.id), ['review'])
})
