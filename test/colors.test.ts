/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readLook, saveLook, usualLook } from '../look.ts'
import { accents, contrast, coverColors, legible, mix, paletteFor, projectColors, scenes, type Colors } from '../theme.ts'

const looks: { name: string; colors: Colors }[] = []
for (const { accent } of accents) {
  for (const mode of ['light', 'dark'] as const) looks.push({ name: mode + ' ' + accent, colors: paletteFor(mode, accent) })
}

function atLeast(least: number, pairs: [string, string, string][], look: string) {
  for (const [what, front, back] of pairs) {
    const found = contrast(front, back)
    assert.equal(found >= least, true, `${look}: ${what} is ${found.toFixed(2)}, and needs ${least}`)
  }
}

test('contrast is counted as WCAG counts it', () => {
  assert.equal(contrast('#000000', '#FFFFFF'), 21)
  assert.equal(contrast('#777777', '#FFFFFF').toFixed(2), '4.48')
})

test('words can be read in every look', () => {
  for (const { name, colors: c } of looks) {
    const pairs: [string, string, string][] = []
    for (const back of ['canvas', 'surface', 'wash', 'accentSoft'] as const) {
      for (const front of ['ink', 'muted', 'accent'] as const) pairs.push([front + ' on ' + back, c[front], c[back]])
    }
    for (const back of ['canvas', 'surface', 'wash', 'dangerSoft'] as const) pairs.push(['danger on ' + back, c.danger, c[back]])
    pairs.push(['a main button', c.onAccent, c.accent])
    for (const back of ['bar', 'barActive'] as const) pairs.push(['the menu', c.onBar, c[back]])
    pairs.push(['a heading in the menu', c.barMuted, c.bar])
    for (const [box, { color, wash }] of Object.entries(c.quadrants)) {
      pairs.push([box, color, wash], [box + ' hint', c.muted, wash], [box + ' on a row', color, c.surface])
    }
    for (const color of projectColors) {
      for (const back of ['canvas', 'surface', 'accentSoft'] as const) pairs.push(['project ' + color, legible(color, c), c[back]])
    }
    atLeast(4.5, pairs, name)
  }
})

test('edges, bars and the keyboard’s ring can be seen in every look', () => {
  for (const { name, colors: c } of looks) {
    const pairs: [string, string, string][] = []
    for (const back of ['canvas', 'surface'] as const) {
      pairs.push(['the edge of a field on ' + back, c.border, c[back]], ['the ring on ' + back, c.accent, c[back]])
    }
    pairs.push(['time planned', c.accent, c.line], ['too much planned', c.danger, c.line])
    for (const color of projectColors) pairs.push(['progress ' + color, legible(color, c), c.wash])
    atLeast(3, pairs, name)
  }
})

test('Focus can be read over every view', () => {
  for (const { name, colors } of looks) {
    if (colors.mode === 'light') continue
    // The panel is see-through. White is the brightest thing that can be behind it.
    const panel = mix('#FFFFFF', '#0C1612', 0.78)
    assert.equal(colors.focus.panel, 'rgba(12, 22, 18, 0.78)')
    atLeast(4.5, [['ink', colors.focus.ink, panel], ['a button', colors.focus.onAccent, colors.focus.accent]], name)
    for (const { scene, far } of scenes) {
      const behind = mix(mix(far, '#FFFFFF', 0.32), '#0C1612', 0.78)
      const pairs: [string, string, string][] = [
        ['small words over ' + scene, colors.focus.muted, behind],
        ['a setting over ' + scene, colors.muted, behind],
        ['a chosen view over ' + scene, colors.accent, behind],
      ]
      atLeast(4.5, pairs, name)
    }
  }
})

test('the letters on a cover can be read', () => {
  for (const color of [...coverColors, ...projectColors]) atLeast(4.5, [['letters', '#FFFFFF', color]], color)
})

test('light and pine are the colours Yatma has always had', () => {
  const { canvas, ink, accent, accentSoft, bar } = paletteFor('light', 'pine')
  assert.deepEqual([canvas, ink, accent, accentSoft, bar], ['#FAFBFA', '#17181C', '#0B6D3C', '#E9F3EC', '#2F5B46'])
})

test('a look is read back as it was saved, and anything else is as usual', () => {
  assert.deepEqual(readLook(saveLook({ mode: 'dark', accent: 'rose' })), { mode: 'dark', accent: 'rose' })
  for (const text of [null, '', 'nonsense', 'null', '[]']) assert.deepEqual(readLook(text), usualLook)
  assert.deepEqual(readLook('{"mode":"dark","accent":"gold"}'), { mode: 'dark', accent: 'pine' })
})

// What shows before the app has loaded can't read theme.ts, so it is written twice.
test('the web page and the opening screen start with the same colours', () => {
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')
  const page = read('../public/index.html')
  const { expo } = JSON.parse(read('../app.json'))
  const splash = expo.plugins.find((plugin: unknown) => Array.isArray(plugin) && plugin[0] === 'expo-splash-screen')[1]
  const light = paletteFor('light', usualLook.accent)
  const dark = paletteFor('dark', usualLook.accent)
  assert.deepEqual([splash.backgroundColor, splash.dark.backgroundColor], [light.canvas, dark.canvas])
  assert.deepEqual([...page.matchAll(/--canvas: (#\w+)/g)].map((match) => match[1]), [light.canvas, dark.canvas])
  assert.deepEqual([...page.matchAll(/--ring: (#\w+)/g)].map((match) => match[1]), [light.accent, dark.accent])
  assert.deepEqual([...page.matchAll(/canvas = '(#\w+)'/g)].map((match) => match[1]), [light.canvas, dark.canvas])
})
