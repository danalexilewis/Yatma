/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ambience, type Sound, type SoundState } from '../ambience.ts'
import { start } from './helpers.ts'

// The settings

test('choosing a view turns its sound on, and the quiet one turns it off', () => {
  const { service, at, check } = start()
  const read = () => service.readPreferences({})
  assert.deepEqual([read().scene, read().volume, read().muted], ['quiet', 0.5, true])
  service.updatePreferences({ ...at(), scene: 'rain' })
  assert.equal(read().muted, false)
  service.setSound({ ...at(), muted: true })
  // Another setting leaves the sound as it is.
  service.updatePreferences({ ...at(), workMinutes: 60 })
  assert.equal(read().muted, true)
  service.updatePreferences({ ...at(), scene: 'ocean' })
  assert.equal(read().muted, false)
  service.updatePreferences({ ...at(), scene: 'quiet' })
  assert.equal(read().muted, true)
  check()
})

test('the volume stays between silent and full, and Quiet has none', () => {
  const { service, at } = start()
  assert.throws(() => service.setSound({ ...at(), volume: 0.4 }), /Quiet has no sound/)
  service.updatePreferences({ ...at(), scene: 'forest' })
  assert.equal(service.setSound({ ...at(), volume: 0.4 }).volume, 0.4)
  assert.throws(() => service.setSound({ ...at(), volume: 1.1 }))
  assert.throws(() => service.setSound({ ...at(), volume: -0.1 }))
  assert.equal(service.readPreferences({}).volume, 0.4)
})

test('the volume isn’t listed as a change, and doesn’t hold back undoing the view', () => {
  const { service, at, last, undo } = start()
  service.updatePreferences({ ...at(), scene: 'forest' })
  const chosen = last()
  service.setSound({ ...at(), volume: 0.2, muted: true })
  assert.equal(last(), chosen)
  assert.deepEqual(undo(chosen).kept, [])
  assert.equal(service.readPreferences({}).scene, 'quiet')
})

// When it plays

// A speaker that writes down what it is asked to do.
function pretend() {
  const log: string[] = []
  const states: SoundState[] = []
  const now = { allowed: true, missing: false }
  const speaker = {
    wake: () => {},
    open: async (sound: Sound) => {
      if (now.missing) throw Error('Missing')
      log.push('open ' + sound)
      return {
        setVolume: (volume: number) => log.push('volume ' + volume),
        start: async () => {
          if (now.allowed) log.push('start ' + sound)
          return now.allowed
        },
        pause: () => log.push('pause ' + sound),
        close: () => log.push('close ' + sound),
      }
    },
  }
  const sound = ambience(speaker, (state) => states.push(state))
  // Waits for whatever has started, and gives what was done since the last time.
  async function done() {
    await new Promise((later) => setTimeout(later))
    return log.splice(0).join(', ')
  }
  return { sound, done, now, state: () => states.at(-1) }
}
const rain = { scene: 'rain', volume: 0.5, muted: false } as const

test('nothing plays before somebody opens Focus', async () => {
  const { sound, done, state } = pretend()
  sound.wants(rain)
  assert.equal(await done(), '')
  sound.begin()
  assert.equal(await done(), 'open rain, volume 0.5, start rain')
  assert.equal(state(), 'playing')
})

test('muting rests the sound, and another view replaces it', async () => {
  const { sound, done, state } = pretend()
  sound.begin()
  sound.wants(rain)
  await done()
  sound.wants({ ...rain, muted: true })
  assert.equal(await done(), 'pause rain')
  assert.equal(state(), 'off')
  sound.wants(rain)
  assert.equal(await done(), 'volume 0.5, start rain')
  sound.wants({ ...rain, scene: 'ocean' })
  assert.equal(await done(), 'open ocean, pause rain, close rain, volume 0.5, start ocean')
  sound.wants({ scene: 'quiet', volume: 0.5, muted: true })
  assert.equal(await done(), 'pause ocean, close ocean')
})

test('it rests while Yatma is out of sight', async () => {
  const { sound, done } = pretend()
  sound.wants(rain)
  sound.begin()
  await done()
  sound.front(false)
  assert.equal(await done(), 'pause rain')
  sound.wants({ ...rain, volume: 0.9 })
  assert.equal(await done(), 'pause rain')
  sound.front(true)
  assert.equal(await done(), 'volume 0.9, start rain')
})

test('changing your mind while a sound loads plays only the last one', async () => {
  const { sound, done } = pretend()
  sound.begin()
  sound.wants(rain)
  sound.wants({ ...rain, scene: 'forest' })
  sound.wants({ ...rain, scene: 'ocean' })
  assert.match(await done(), /start ocean$/)
  sound.wants({ ...rain, scene: 'forest' })
  sound.wants({ ...rain, scene: 'forest', muted: true })
  assert.doesNotMatch(await done(), /start/)
})

test('a browser that waits for a press, and a sound that is missing, are both said', async () => {
  const { sound, done, now, state } = pretend()
  now.allowed = false
  sound.wants(rain)
  sound.begin()
  await done()
  assert.equal(state(), 'waiting')
  now.allowed = true
  sound.begin()
  await done()
  assert.equal(state(), 'playing')
  now.missing = true
  sound.wants({ ...rain, scene: 'forest' })
  await done()
  assert.equal(state(), 'failed')
  now.missing = false
  sound.begin()
  assert.equal(await done(), 'open forest, volume 0.5, start forest')
})
