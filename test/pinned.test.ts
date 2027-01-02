/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { HOUR, MINUTE, start } from './helpers.ts'

// Items held to a time

// Three half-hour tasks, and where each falls in minutes from the moment of looking.
function three() {
  const app = start()
  for (const title of ['A', 'B', 'C']) app.add(title)
  const call = app.service.addEntry({ ...app.at(), kind: 'activity', title: 'Call', minutes: 30 }).id
  const pin = (entryId: string, minutesAway: number | null) => {
    const when = app.at()
    const pinnedAt = minutesAway === null ? null : when.now + minutesAway * MINUTE
    app.service.pinEntry({ ...when, entryId, pinnedAt })
  }
  const view = () => {
    const when = app.at()
    return app.service.viewDay(when).stack.map(({ entry, starts, ends, stops }) => ({
      title: entry.title,
      starts: Math.round((starts - when.now) / MINUTE),
      ends: Math.round((ends - when.now) / MINUTE),
      stops,
    }))
  }
  return { ...app, call, pin, view }
}

test('what a pinned item lands on stops for it, then carries on', () => {
  const { call, pin, view, check } = three()
  pin(call, 45)
  assert.deepEqual(view(), [
    { title: 'A', starts: 0, ends: 30, stops: null },
    { title: 'B', starts: 30, ends: 90, stops: 'Call' },
    { title: 'Call', starts: 45, ends: 75, stops: null },
    { title: 'C', starts: 90, ends: 120, stops: null },
  ])
  check()
})

test('a pinned item after the work is done waits for its time, and one that is overdue comes first', () => {
  const { call, pin, view, wait } = three()
  pin(call, 4 * 60)
  assert.deepEqual(view().at(-1), { title: 'Call', starts: 240, ends: 270, stops: null })
  wait(5 * HOUR)
  assert.equal(view()[0].title, 'Call')
})

test('moving items passes over the pinned one, and unpinning puts it at the end', () => {
  const { service, at, call, pin, stack, entryId, check } = three()
  pin(call, 10)
  service.moveEntry({ ...at(), entryId: entryId('C'), to: 'top' })
  assert.deepEqual(stack(), ['C', 'Call', 'A', 'B'])
  service.moveEntry({ ...at(), entryId: entryId('B'), to: 'up' })
  assert.deepEqual(stack(), ['C', 'Call', 'B', 'A'])
  pin(call, null)
  assert.deepEqual(stack(), ['C', 'B', 'A', 'Call'])
  assert.throws(() => service.pinEntry({ ...at(), entryId: 'gone', pinnedAt: null }), /no longer in the stack/)
  check()
})

test('one whose time has passed does not go ahead of the item being timed', () => {
  const { service, at, call, pin, stack, entryId, wait } = three()
  pin(call, 10)
  service.playEntry({ ...at(), entryId: entryId('A') })
  wait(15 * MINUTE)
  assert.deepEqual(stack(), ['A', 'Call', 'B', 'C'])
  service.pauseEntry(at())
  assert.deepEqual(stack(), ['Call', 'A', 'B', 'C'])
})
