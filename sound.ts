import { createAudioPlayer, setAudioModeAsync } from 'expo-audio'
import { Platform } from 'react-native'
import type { Player, Sound } from './ambience.ts'

// Opens a sound on this device. A phone plays it with expo-audio. A browser plays it with its own
// Web Audio instead, because its usual player leaves a short silence each time a sound starts over.

// assets/ambience/README.md says where these come from.
const files = {
  forest: require('./assets/ambience/forest.m4a'),
  rain: require('./assets/ambience/rain.m4a'),
  ocean: require('./assets/ambience/ocean.m4a'),
}

type Fetch = (address: string) => Promise<ArrayBuffer>

export function speakerFor(fetch: Fetch) {
  if (Platform.OS !== 'web') return { wake: () => {}, open: openOnPhone }
  return {
    wake: () => {
      // Without Web Audio, opening the sound fails, which is then said.
      if (typeof AudioContext !== 'undefined') output().resume()
    },
    open: (sound: Sound) => openInBrowser(sound, fetch),
  }
}

function wait(time: number) {
  return new Promise<void>((done) => setTimeout(done, time))
}

// How long to give a phone to load a sound that is already on it.
const LONGEST = 5000

async function openOnPhone(sound: Sound): Promise<Player> {
  // The silent switch is for calls and messages. Somebody who starts a sound wants to hear it.
  await setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: false })
  const player = createAudioPlayer(files[sound])
  player.loop = true
  return {
    setVolume: (volume) => {
      player.volume = volume
    },
    start: async () => {
      player.play()
      for (let waited = 0; !player.isLoaded; waited += 100) {
        if (player.currentStatus.error || waited > LONGEST) throw Error('The sound didn’t load.')
        await wait(100)
      }
      return true
    },
    pause: () => player.pause(),
    close: () => player.remove(),
  }
}

let shared: AudioContext | undefined
function output() {
  shared ??= new AudioContext()
  return shared
}

// Every sound is this many seconds long.
const LENGTH = 36
// Some browsers keep the short silence that packing a sound puts in front of it.
const SILENCE = 2112 / 24000

async function openInBrowser(sound: Sound, fetch: Fetch): Promise<Player> {
  const context = output()
  const buffer = await context.decodeAudioData(await fetch(files[sound]))
  const loudness = context.createGain()
  loudness.connect(context.destination)
  const source = context.createBufferSource()
  source.buffer = buffer
  source.loop = true
  source.loopStart = Math.min(SILENCE, Math.max(0, buffer.duration - LENGTH))
  source.loopEnd = Math.min(buffer.duration, source.loopStart + LENGTH)
  source.connect(loudness)
  let playing = false
  return {
    setVolume: (volume) => {
      // Over a twentieth of a second, because a sudden step clicks.
      loudness.gain.setTargetAtTime(volume, context.currentTime, 0.05)
    },
    start: async () => {
      if (!playing) source.start(0, source.loopStart)
      playing = true
      // A browser that is waiting for a press never answers, so don't wait for it.
      await Promise.race([context.resume(), wait(400)])
      return context.state === 'running'
    },
    pause: () => {
      context.suspend()
    },
    close: () => {
      if (playing) source.stop()
      loudness.disconnect()
    },
  }
}
