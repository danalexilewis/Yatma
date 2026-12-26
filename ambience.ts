import type { Scene } from './schema.ts'

// Decides when the sound behind Focus plays. It knows nothing about phones or browsers: sound.ts
// gives it a way to open each sound.

export type Sound = Exclude<Scene, 'quiet'>
export type Wish = { scene: Scene; volume: number; muted: boolean }

// `waiting` is a browser that won't make a sound until somebody presses something.
export type SoundState = 'off' | 'opening' | 'playing' | 'waiting' | 'failed'

export type Player = {
  setVolume: (volume: number) => void
  // False when it has to wait for a press.
  start: () => Promise<boolean>
  // Stops where it is, so that it can go on from there.
  pause: () => void
  close: () => void
}

type Speaker = {
  // Called in the middle of a press, before anything has loaded. A browser asks for that.
  wake: () => void
  open: (sound: Sound) => Promise<Player>
}

export function ambience(speaker: Speaker, tell: (state: SoundState) => void) {
  let wish: Wish = { scene: 'quiet', volume: 0.5, muted: true }
  // Nothing plays until somebody opens Focus or sets the sound.
  let begun = false
  // Whether Yatma is what is on the screen.
  let inFront = true
  let opened: { sound: Sound; player: Promise<Player> } | null = null
  // Counts what was asked for, so that whatever finishes loading late is ignored.
  let turn = 0

  function whenOpen(action: (player: Player) => void) {
    // A sound that never opened has nothing to stop.
    opened?.player.then(action, () => {})
  }

  async function settle() {
    turn += 1
    const mine = turn
    const { scene, volume, muted } = wish
    if (opened && opened.sound !== scene) {
      whenOpen((player) => {
        player.pause()
        player.close()
      })
      opened = null
    }
    if (!begun || muted || scene === 'quiet') {
      whenOpen((player) => player.pause())
      tell('off')
      return
    }
    if (!inFront) {
      whenOpen((player) => player.pause())
      return
    }
    speaker.wake()
    if (!opened) {
      tell('opening')
      opened = { sound: scene, player: speaker.open(scene) }
    }
    try {
      const player = await opened.player
      if (mine !== turn) return
      player.setVolume(volume)
      const started = await player.start()
      if (mine !== turn) return
      if (started) tell('playing')
      else tell('waiting')
    } catch {
      if (mine !== turn) return
      // The next try opens it afresh.
      opened = null
      tell('failed')
    }
  }

  return {
    // What the settings say now. Nothing happens when they are as they were.
    wants: (next: Wish) => {
      const same = next.scene === wish.scene && next.volume === wish.volume && next.muted === wish.muted
      wish = { scene: next.scene, volume: next.volume, muted: next.muted }
      if (!same) settle()
    },
    // Focus has opened, or somebody pressed “Start sound”.
    begin: () => {
      begun = true
      settle()
    },
    front: (next: boolean) => {
      if (next === inFront) return
      inFront = next
      settle()
    },
  }
}
