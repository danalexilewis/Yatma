/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { findPlaces, sectionFor } from '../places.ts'
import { start, today } from './helpers.ts'

function filled() {
  const app = start()
  const garden = app.addProject('Garden')
  const dig = app.add('Dig a pond', today, garden)
  app.add('Tidy the garden shed', null)
  app.service.completeTask({ ...app.at(), taskId: app.add('Buy a spade', null) })
  app.service.deleteTasks({ ...app.at(), taskIds: [app.add('Old garden plan', null)] })
  const projects = app.service.listProjects({ today }).map((row) => row.project)
  const find = (query: string) => findPlaces(query, projects, app.service.listTasks({ today, show: 'all' }))
  const titles = (query: string) => find(query).map((place) => place.title)
  return { app, garden, dig, find, titles }
}

test('before anything is typed, there are places and projects and no tasks', () => {
  const { titles } = filled()
  assert.deepEqual(titles('').slice(0, 3), ['Today', 'Tasks', 'Projects'])
  assert.equal(titles('  ').includes('Garden'), true)
  assert.equal(titles('').includes('Dig a pond'), false)
})

test('typing finds tasks, projects, places and parts of the settings', () => {
  const { find, titles, garden, dig } = filled()
  // Names that begin with it, names that have it, then what belongs to it. Deleted ones are left out.
  assert.deepEqual(titles('GARDEN'), ['Garden', 'Tidy the garden shed', 'Dig a pond'])
  assert.deepEqual(find('garden').map((place) => place.href).slice(0, 1), [`/projects/${garden}`])
  assert.deepEqual(find('dig').map((place) => place.href), [`/tasks/${dig}`])
  assert.match(find('spade')[0].about, /Done/)
  assert.equal(find('appearance')[0].href, '/settings?section=appearance')
  assert.deepEqual(titles('gar-001'), ['Dig a pond'])
  assert.deepEqual(titles('zebra'), [])
})

test('no more than thirty are offered', () => {
  const { app, titles } = filled()
  for (let i = 0; i < 40; i++) app.add('Same ' + i, null)
  assert.equal(titles('same').length, 30)
})

test('a settings address that isn’t there opens the first part', () => {
  assert.equal(sectionFor('sound'), 'sound')
  assert.equal(sectionFor('nope'), 'appearance')
  assert.equal(sectionFor(undefined), 'appearance')
})
