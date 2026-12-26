/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initials, linkIn, pictureInPage, picturesFor } from '../cover.ts'
import { columnAt, placeAt, scrollStep } from '../drop.ts'
import { sampleWorkspace } from '../sample.ts'

// Two lists: three rows of 60 with a gap of 10, then an empty one.
const rows = ['a', 'b', 'c'].map((id, i) => ({ id, top: 100 + i * 70, bottom: 160 + i * 70 }))
const areas = [
  { id: 'today', top: 100, bottom: 300, rows },
  { id: 'suggested', top: 400, bottom: 444, rows: [] },
]

test('a dragged row lands before the first row whose middle is below it', () => {
  assert.deepEqual(placeAt(areas, 110, 'c'), { list: 'today', before: 'a' })
  assert.deepEqual(placeAt(areas, 150, 'c'), { list: 'today', before: 'b' })
  assert.deepEqual(placeAt(areas, 290, 'a'), { list: 'today', before: null })
  assert.deepEqual(placeAt(areas, 420, 'a'), { list: 'suggested', before: null })
  // Above and below everything, the nearest list takes it.
  assert.deepEqual(placeAt(areas, 0, 'c'), { list: 'today', before: 'a' })
  assert.deepEqual(placeAt(areas, 900, 'c'), { list: 'suggested', before: null })
})

test('a row let go where it was stays there', () => {
  assert.equal(placeAt(areas, 190, 'b'), null)
  assert.equal(placeAt(areas, 215, 'b'), null)
  assert.equal(placeAt(areas, 290, 'c'), null)
  assert.equal(placeAt([], 100, 'a'), null)
})

test('the page scrolls faster nearer its edge, and not in the middle', () => {
  assert.equal(scrollStep(300, 0, 600), 0)
  assert.equal(scrollStep(0, 0, 600), -14)
  assert.equal(scrollStep(600, 0, 600), 14)
  assert.ok(scrollStep(540, 0, 600) < scrollStep(580, 0, 600))
  assert.deepEqual([0, 199, 201, 599, 700].map((x) => columnAt(x, 0, 600, 3)), [0, 0, 1, 2, 2])
})

test('a cover tries its own picture, then the page it links to, then its project’s', () => {
  const { tasks, projects } = sampleWorkspace('2026-12-23', 0)
  const task = { ...tasks[1], notes: 'See https://shop.example.com/wool?x=1.', picture: 'https://example.com/a.jpg' }
  const project = { ...projects[0], picture: 'https://example.com/p.jpg' }
  assert.equal(linkIn(task), 'https://shop.example.com/wool?x=1')
  assert.deepEqual(picturesFor(task, project, 'https://shop.example.com/og.jpg'), [
    'https://example.com/a.jpg',
    'https://shop.example.com/og.jpg',
    'https://shop.example.com/apple-touch-icon.png',
    'https://shop.example.com/favicon.ico',
    'https://example.com/p.jpg',
  ])
  assert.deepEqual(picturesFor(tasks[0], null, null), [])
  assert.equal(linkIn({ title: 'See http://example.com', notes: '' }), undefined)
  assert.equal(initials('garden studio plans'), 'GS')
})

test('the picture of a page is read from its HTML', () => {
  const address = 'https://example.com/a/b'
  assert.equal(pictureInPage('<meta property="og:image" content="/c.png?a=1&amp;b=2">', address), 'https://example.com/c.png?a=1&b=2')
  assert.equal(pictureInPage("<meta content='https://example.org/d.jpg' name='twitter:image'/>", address), 'https://example.org/d.jpg')
  assert.equal(pictureInPage('<meta property="og:image" content="http://example.com/c.png">', address), null)
  assert.equal(pictureInPage('<p>Nothing</p>', address), null)
})
