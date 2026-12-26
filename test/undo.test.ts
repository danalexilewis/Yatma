/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MINUTE, start, today, tomorrow, type Started } from './helpers.ts'

function edit({ service, at, task }: Started, taskId: string, changes: { title?: string; notes?: string; projectId?: string | null }) {
  const { title, notes, projectId, priority, estimate, dueDate, todos } = task(taskId)
  service.updateTask({ ...at(), taskId, title, notes, projectId, priority, estimate, dueDate, todos, ...changes })
}

test('undo leaves later edits to other fields alone', () => {
  const app = start()
  const taskId = app.add('Rite')
  edit(app, taskId, { title: 'Write' })
  const renamed = app.last()
  edit(app, taskId, { notes: 'In pencil' })
  assert.deepEqual(app.undo(renamed).kept, [])
  assert.deepEqual([app.task(taskId).title, app.task(taskId).notes], ['Rite', 'In pencil'])
  assert.deepEqual(app.stack(), ['Rite'])
  app.check()
})

test('undo keeps a later edit to the same field, and says so', () => {
  const app = start()
  const taskId = app.add('A')
  edit(app, taskId, { title: 'B', notes: 'One' })
  const first = app.last()
  edit(app, taskId, { title: 'C' })
  const result = app.undo(first)
  assert.deepEqual(result.kept, ['C'])
  assert.deepEqual([app.task(taskId).title, app.task(taskId).notes], ['C', ''])
  app.check()
})

test('a field changed away and back again still counts as changed later', () => {
  const app = start()
  const taskId = app.add('A')
  edit(app, taskId, { title: 'B' })
  const first = app.last()
  edit(app, taskId, { title: 'C' })
  edit(app, taskId, { title: 'B' })
  assert.throws(() => app.undo(first), /Nothing was undone.*Changed since: B/)
  assert.equal(app.task(taskId).title, 'B')
  assert.equal(app.service.listChanges({}).every((change) => change.undone === null), true)
})

test('undoing the later change first frees the earlier one', () => {
  const app = start()
  const taskId = app.add('A')
  edit(app, taskId, { title: 'B' })
  const first = app.last()
  edit(app, taskId, { title: 'C' })
  app.undo(app.last())
  app.undo(first)
  assert.equal(app.task(taskId).title, 'A')
})

test('several changes are undone together, with a reason', () => {
  const app = start()
  const taskId = app.add('A')
  edit(app, taskId, { title: 'B' })
  const first = app.last()
  edit(app, taskId, { title: 'C' })
  const second = app.last()
  const other = app.add('Other')
  // The order they are given in doesn't matter.
  app.service.undoChanges({ ...app.at(), changeIds: [first, second], reason: 'Wrong task' })
  assert.equal(app.task(taskId).title, 'A')
  assert.equal(app.task(other).title, 'Other')
  const past = app.service.listChanges({ taskId })
  assert.deepEqual(past.map((change) => change.undone?.reason), ['Wrong task', 'Wrong task', undefined])
  assert.throws(() => app.undo(first), /no longer be undone/)
})

test('undoing Complete keeps a time that was corrected later', () => {
  const app = start()
  const taskId = app.add('A')
  app.service.completeTask({ ...app.at(), taskId })
  const completed = app.last()
  app.service.reportTime({ ...app.at(), taskId, minutes: 55 })
  assert.throws(() => app.undo(completed), /Changed since: A/)
  assert.deepEqual([app.task(taskId).status, app.task(taskId).actual], ['done', 55])
  assert.equal(app.service.viewDay(app.at()).finished.length, 1)
})

test('undoing Complete puts the task back in the stack', () => {
  const app = start()
  const taskId = app.add('A')
  app.service.completeTask({ ...app.at(), taskId })
  app.undo(app.last())
  assert.equal(app.task(taskId).status, 'todo')
  assert.deepEqual(app.stack(), ['A'])
  app.check()
})

test('a later day is not lost by undoing an earlier wait, and the other way round', () => {
  const app = start()
  const taskId = app.add('A', null)
  app.service.waitForReply({ ...app.at(), taskId, day: tomorrow })
  const waited = app.last()
  app.service.scheduleTask({ ...app.at(), taskId, day: today })
  const planned = app.last()
  assert.throws(() => app.undo(waited), /Nothing was undone/)
  assert.deepEqual([app.task(taskId).scheduledDate, app.task(taskId).followUpOn], [today, null])
  app.undo(planned)
  assert.deepEqual([app.task(taskId).scheduledDate, app.task(taskId).followUpOn], [null, tomorrow])
  app.check()
})

test('a new task somebody has worked on since stays', () => {
  const app = start()
  const taskId = app.add('A')
  const added = app.last()
  app.service.playEntry({ ...app.at(), entryId: app.entryId('A') })
  app.wait(5 * MINUTE)
  app.service.pauseEntry(app.at())
  assert.throws(() => app.undo(added), /Changed since: A/)
  assert.equal(app.service.viewTask({ ...app.at(), taskId }).worked > 5 * MINUTE, true)
  app.check()
})

test('a new task that only moved in the list goes away', () => {
  const app = start()
  app.add('A')
  const added = app.last()
  app.add('B')
  app.service.moveEntry({ ...app.at(), entryId: app.entryId('B'), to: 'top' })
  app.undo(added)
  assert.deepEqual(app.stack(), ['B'])
  app.check()
})

test('a new project with a task in it stays', () => {
  const app = start()
  const projectId = app.addProject('Garden')
  const added = app.last()
  const taskId = app.add('Dig', null, projectId)
  assert.throws(() => app.undo(added))
  // With nothing pointing at it, it can go.
  edit(app, taskId, { projectId: null })
  app.undo(added)
  assert.equal(app.data.projects.length, 0)
  app.check()
})

test('undoing a change doesn’t stop a clock that was started later', () => {
  const app = start()
  app.add('A')
  app.add('B')
  const entryId = app.entryId('B')
  app.service.moveEntry({ ...app.at(), entryId, to: 'top' })
  const moved = app.last()
  app.service.playEntry({ ...app.at(), entryId })
  app.wait(MINUTE)
  app.undo(moved)
  assert.equal(app.service.viewDay(app.at()).running, entryId)
})

test('undoing Start stops its clock and keeps the time', () => {
  const app = start()
  app.add('A')
  app.add('B')
  app.service.playEntry({ ...app.at(), entryId: app.entryId('B') })
  app.wait(3 * MINUTE)
  app.undo(app.last())
  assert.equal(app.service.viewDay(app.at()).running, null)
  assert.deepEqual(app.stack(), ['A', 'B'])
  assert.equal(app.data.intervals.length, 1)
  app.check()
})

test('deleting can be undone, and so can bringing back', () => {
  const app = start()
  const taskId = app.add('A')
  app.service.deleteTasks({ ...app.at(), taskIds: [taskId] })
  assert.deepEqual(app.stack(), [])
  app.undo(app.last())
  assert.deepEqual(app.stack(), ['A'])
  assert.equal(app.task(taskId).deleted, null)
  app.check()
})

test('a change to several tasks goes back, except where one changed later', () => {
  const app = start()
  const ids = ['A', 'B', 'C'].map((title) => app.add(title, null))
  app.service.changeTasks({ ...app.at(), taskIds: ids, priority: 'high' })
  const changed = app.last()
  assert.equal(app.service.readLastChange({})!.about, '3 items')
  app.service.changeTasks({ ...app.at(), taskIds: [ids[1]], priority: 'low' })
  assert.deepEqual(app.undo(changed).kept, ['B'])
  assert.deepEqual(ids.map((id) => app.task(id).priority), [null, 'low', null])
})

test('correcting time can be undone, without losing a later correction', () => {
  const app = start()
  const taskId = app.add('A')
  app.service.playEntry({ ...app.at(), entryId: app.entryId('A') })
  app.wait(10 * MINUTE)
  app.service.pauseEntry(app.at())
  const [{ interval }] = app.service.listTime({ ...app.at(), taskId })
  app.service.correctTime({ ...app.at(), intervalId: interval.id, minutes: 4 })
  const first = app.last()
  app.service.correctTime({ ...app.at(), intervalId: interval.id, minutes: 6 })
  assert.throws(() => app.undo(first), /the time you corrected/)
  app.undo(app.last())
  app.undo(first)
  assert.equal(app.service.listTime({ ...app.at(), taskId })[0].interval.corrected, null)
})

test('a break taken off stays off after an unrelated undo, and comes back with its own', () => {
  const app = start()
  for (const title of ['A', 'B', 'C', 'D', 'E', 'F']) app.add(title)
  app.service.removeEntry({ ...app.at(), entryId: app.entryId('Break') })
  const removed = app.last()
  assert.equal(app.stack().includes('Break'), false)
  app.service.setBudget({ ...app.at(), minutes: 100 })
  app.undo(removed)
  assert.deepEqual(app.stack(), ['A', 'B', 'C', 'D', 'Break', 'E', 'F'])
  assert.equal(app.data.days[0].budget, 100)
})

test('saving a form without a change leaves nothing to undo', () => {
  const app = start()
  const taskId = app.add('A')
  const added = app.last()
  edit(app, taskId, {})
  assert.equal(app.last(), added)
})

// A repeatable run of random numbers.
function dice(seed: number) {
  let value = seed
  return (sides: number) => {
    value = (value * 48271) % 2147483647
    return value % sides
  }
}

function randomChange(app: Started, roll: (sides: number) => number) {
  const { service, at, data } = app
  const task = data.tasks[roll(Math.max(1, data.tasks.length))]
  const stack = service.viewDay(at()).stack
  const entry = stack[roll(Math.max(1, stack.length))]?.entry
  const project = data.projects[roll(Math.max(1, data.projects.length))]
  const day = [null, today, tomorrow][roll(3)]
  const actions = [
    () => app.add('Task ' + roll(1000), day, project?.id ?? null),
    () => app.addProject('Project ' + roll(1000)),
    () => edit(app, task.id, { title: 'Name ' + roll(1000) }),
    () => edit(app, task.id, { notes: 'Note ' + roll(1000), projectId: project?.id ?? null }),
    () => service.scheduleTask({ ...at(), taskId: task.id, day }),
    () => service.waitForReply({ ...at(), taskId: task.id, day: tomorrow }),
    () => service.replyReceived({ ...at(), taskId: task.id }),
    () => service.completeTask({ ...at(), taskId: task.id }),
    () => service.reopenTask({ ...at(), taskId: task.id }),
    () => service.cancelTask({ ...at(), taskId: task.id }),
    () => service.deleteTasks({ ...at(), taskIds: [task.id] }),
    () => service.restoreTasks({ ...at(), taskIds: [task.id] }),
    () => service.changeTasks({ ...at(), taskIds: [task.id], priority: 'low', projectId: project?.id }),
    () => service.playEntry({ ...at(), entryId: entry.id }),
    () => service.pauseEntry(at()),
    () => service.takeBreak(at()),
    () => service.finishEntry({ ...at(), entryId: entry.id }),
    () => service.removeEntry({ ...at(), entryId: entry.id }),
    () => service.laterEntry({ ...at(), entryId: entry.id }),
    () => service.deferEntry({ ...at(), entryId: entry.id, day: tomorrow }),
    () => service.placeEntry({ ...at(), entryId: entry.id, before: stack[roll(stack.length)].entry.id }),
    () => service.resizeEntry({ ...at(), entryId: entry.id, minutes: 1 + roll(90) }),
    () => service.suggestTask({ ...at(), taskId: task.id, before: null }),
    () => service.correctTime({ ...at(), intervalId: data.intervals[0].id, minutes: roll(60) }),
  ]
  app.wait(roll(10) * MINUTE)
  try {
    actions[roll(actions.length)]()
  } catch {
    // Being refused is fine. It must only leave everything as it was.
  }
}

test('whatever is undone, the workspace stays valid and later work survives', () => {
  for (let seed = 1; seed <= 400; seed++) {
    const roll = dice(seed)
    const app = start()
    for (let i = 0; i < 25; i++) randomChange(app, roll)
    const ready = app.data.changes.filter((change) => change.undone === null)
    if (ready.length === 0) continue
    const chosen = ready.filter(() => roll(3) === 0)
    if (chosen.length === 0) chosen.push(ready[0])
    const before = structuredClone(app.data)
    let undone: string[] = []
    try {
      undone = app.undo(...chosen.map((change) => change.id)).undone
    } catch {
      assert.deepEqual(app.data, before, 'A refused undo changed something, with seed ' + seed)
      continue
    }
    app.check()
    // Each field written by a change that wasn't undone still has the last value it was given.
    const written = new Map<string, unknown>()
    for (const change of before.changes.filter((item) => item.undone === null)) {
      for (const row of change.rows) {
        if (row.table !== 'tasks' && row.table !== 'projects') continue
        for (const [name, value] of Object.entries(row.after ?? {})) {
          const key = row.table + ' ' + row.id + ' ' + name
          if (undone.includes(change.id)) written.delete(key)
          else if (name !== 'position' && name !== 'updated') written.set(key, value)
        }
      }
    }
    for (const [key, value] of written) {
      const [table, id, name] = key.split(' ') as ['tasks' | 'projects', string, string]
      const list: { id: string }[] = app.data[table]
      const record = list.find((item) => item.id === id) as Record<string, unknown> | undefined
      assert.ok(record, 'Lost ' + key + ', with seed ' + seed)
      assert.deepEqual(record[name], value, 'Changed ' + key + ', with seed ' + seed)
    }
    // Finished work is never left in the stack, and open work for today is in it once.
    const stack = app.service.viewDay(app.at()).stack.flatMap((item) => item.entry.taskId ?? [])
    const due = app.data.tasks.filter((item) => item.deleted === null && item.scheduledDate === today && ['todo', 'in_progress'].includes(item.status))
    assert.deepEqual(stack.toSorted(), due.map((item) => item.id).toSorted(), 'With seed ' + seed)
  }
})
