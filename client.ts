import 'expo-sqlite/localStorage/install'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { Appearance, AppState, Platform, useColorScheme } from 'react-native'
import { ambience, type SoundState } from './ambience.ts'
import { readLook, saveLook, usualLook, type Look } from './look.ts'
import { pictureInPage } from './cover.ts'
import { dayOf } from './format.ts'
import { noticesFor, underWay, type Running } from './notices.ts'
import { askToNotify, canNotify, scheduleNotices } from './notify.ts'
import { sampleWorkspace } from './sample.ts'
import { readSaved } from './saved.ts'
import type { Workspace } from './schema.ts'
import { connect } from './services/yatma.service.ts'
import { speakerFor } from './sound.ts'

// Today in the phone's own time zone, as 2026-12-26.
export function today() {
  return dayOf(Date.now())
}

// The time and the day, which nearly every request needs.
export function at() {
  return { now: Date.now(), today: today() }
}

// The workspace is saved as text on the phone, or in the browser, after every change. The
// line at the top of this file gives a phone the same localStorage a browser has.
const WORKSPACE = 'yatma.workspace'
// Where a saved workspace goes when Yatma can't read it, so that it is never written over.
const UNREADABLE = 'yatma.workspace.unreadable'

// What to tell somebody about their saved work, or '' when all is well.
let trouble = ''
let hasSaved = false
// Whether saving may write over what is there. Not while it is the only copy of unreadable work.
let mayReplace = true

function readStorage() {
  try {
    return localStorage.getItem(WORKSPACE)
  } catch {
    // Some places have no storage, such as Strata's canvas. Yatma then starts afresh.
    return null
  }
}

function openWorkspace(): Workspace {
  const saved = readStorage()
  if (!saved) return sampleWorkspace(today(), Date.now())
  try {
    return readSaved(saved)
  } catch {
    keepAside(saved)
    return sampleWorkspace(today(), Date.now())
  }
}

function keepAside(saved: string) {
  try {
    localStorage.setItem(UNREADABLE, saved)
    trouble = 'Yatma couldn’t read your saved work, so it started afresh. The old copy is kept on this device.'
  } catch {
    mayReplace = false
    trouble =
      'Yatma couldn’t read your saved work, and there is no room here to set it aside. So that it isn’t lost, nothing you do now is saved. Free some space, then open Yatma again.'
  }
}

function save() {
  if (!mayReplace) return
  try {
    localStorage.setItem(WORKSPACE, JSON.stringify(workspace))
    if (trouble === NO_ROOM) trouble = ''
    hasSaved = true
  } catch {
    // Where nothing was ever saved there is no storage, and nothing to warn about.
    if (hasSaved) trouble = NO_ROOM
  }
}
const NO_ROOM = 'This device has no room left, so your last changes aren’t saved. Free some space, then change anything.'

export function saveTrouble() {
  return trouble
}

const workspace = openWorkspace()
export const service = connect(workspace)
service.openDay(at())
save()

// Reminders and the Lock Screen follow the stack. They are told only when what they show changes.
let outside = ''
let underway: Running | null = null
const runningListeners = new Set<(running: Running | null) => void>()
let scheduling = Promise.resolve()
function tellOutside(again = false) {
  const now = Date.now()
  const day = service.viewDay({ now, today: dayOf(now) })
  const notices = noticesFor(day, service.readPreferences({}), now)
  const running = underWay(day, now)
  const next = JSON.stringify([notices, running])
  if (next === outside && !again) return
  outside = next
  // One after another, so an older plan never lands on top of a newer one.
  scheduling = scheduling.then(() => scheduleNotices(notices)).catch(() => {})
  underway = running
  runningListeners.forEach((listener) => listener(running))
}
tellOutside(true)
AppState.addEventListener('change', (state) => {
  if (state === 'active') tellOutside(true)
})

// Hears which item is under way, now and whenever that changes. `lockScreen.ts` shows it.
export function watchRunning(listener: (running: Running | null) => void) {
  runningListeners.add(listener)
  listener(underway)
}

export const remindersWork = canNotify

// Asks the phone to let Yatma notify. Returns why not, or ''.
export async function allowReminders() {
  try {
    if (!(await askToNotify())) return 'Notifications are off for Yatma. Turn them on in your phone’s settings.'
  } catch {
    return 'Your phone couldn’t be asked. Try again.'
  }
  tellOutside(true)
  return ''
}

// The sound behind Focus. It follows the settings, whichever screen changes them.
let soundState: SoundState = 'off'
const soundListeners = new Set<() => void>()
function subscribeToSound(listener: () => void) {
  soundListeners.add(listener)
  return () => {
    soundListeners.delete(listener)
  }
}
function currentSound() {
  return soundState
}

async function loadSound(address: string) {
  const response = await fetch(address)
  if (!response.ok) throw Error('The sound didn’t load.')
  return response.arrayBuffer()
}

const sound = ambience(speakerFor(loadSound), (state) => {
  soundState = state
  soundListeners.forEach((listener) => listener())
})
sound.wants(service.readPreferences({}))
// It rests while Yatma is out of sight, and goes on from there.
AppState.addEventListener('change', (state) => sound.front(state !== 'background'))

export function useSoundState() {
  return useSyncExternalStore(subscribeToSound, currentSound, currentSound)
}

// Lets the chosen sound play from now on. Focus does this as it opens, and so does a press on
// “Start sound”.
export function beginSound() {
  sound.begin()
}

let revision = 0
const listeners = new Set<() => void>()
function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
function current() {
  return revision
}

// Read through `service` during render; call this so the screen redraws after a change.
export function useWorkspace() {
  return useSyncExternalStore(subscribe, current, current)
}

// Every write goes through here, so it is saved and every screen hears about it.
export function change<T>(action: () => T): T {
  const result = action()
  save()
  sound.wants(service.readPreferences({}))
  tellOutside()
  revision += 1
  listeners.forEach((listener) => listener())
  return result
}

// Runs something that may be refused. Returns the reason, or '' when it worked.
export function attempt(action: () => void) {
  try {
    action()
    return ''
  } catch (error) {
    if (error instanceof Error) return error.message
    return 'That didn’t work. Try again.'
  }
}

// Redraws a screen as time passes, and opens the new day if midnight goes by.
export function useClock(every: number) {
  const [, setTicks] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => {
      const { day } = service.viewDay(at())
      if (!day.opened) change(() => service.openDay(at()))
      setTicks((count) => count + 1)
    }, every)
    return () => clearInterval(timer)
  }, [every])
}

// Puts the sample workspace back.
export function startAgain() {
  change(() => {
    const fresh = sampleWorkspace(today(), Date.now())
    for (const key of Object.keys(fresh) as (keyof Workspace)[]) {
      const list: unknown[] = workspace[key]
      list.splice(0, list.length, ...fresh[key])
    }
    service.openDay(at())
  })
}

// How Yatma looks. It belongs to this device and not to the workspace, so it is kept apart from
// it: undo and starting again leave it as it is. public/index.html reads it as well, to have the
// right colours before the app has loaded.
const LOOK = 'yatma.appearance'

function openLook() {
  try {
    return readLook(localStorage.getItem(LOOK))
  } catch {
    return usualLook
  }
}

let look = openLook()
const lookListeners = new Set<() => void>()
function subscribeToLook(listener: () => void) {
  lookListeners.add(listener)
  return () => {
    lookListeners.delete(listener)
  }
}
function currentLook() {
  return look
}

function showLook(next: Look) {
  look = next
  // The phone's own parts, such as its keyboard and alerts, follow too. A browser can't do this.
  if (Platform.OS !== 'web') {
    let scheme: 'light' | 'dark' | 'unspecified' = 'unspecified'
    if (look.mode !== 'system') scheme = look.mode
    Appearance.setColorScheme(scheme)
  }
  lookListeners.forEach((listener) => listener())
}
if (look.mode !== 'system') showLook(look)

export function setLook(changes: Partial<Look>) {
  const next = { ...look, ...changes }
  try {
    localStorage.setItem(LOOK, saveLook(next))
  } catch {
    // With no room to keep it, the choice lasts until Yatma closes.
  }
  showLook(next)
}

// Another tab may change it.
if (Platform.OS === 'web' && typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === LOOK || event.key === null) showLook(readLook(event.newValue))
  })
}

// What was chosen, and whether that comes to light or dark at the moment.
export function useLook() {
  const chosen = useSyncExternalStore(subscribeToLook, currentLook, currentLook)
  const device = useColorScheme()
  let mode: 'light' | 'dark' = 'light'
  if (chosen.mode === 'dark') mode = 'dark'
  if (chosen.mode === 'system' && device === 'dark') mode = 'dark'
  return { ...chosen, shown: mode }
}

const pagePictures = new Map<string, Promise<string | null>>()

// Finds the picture of a web page a task mentions. A browser isn't allowed to read other
// sites, so there it finds none.
export function findPagePicture(address: string) {
  if (Platform.OS === 'web') return Promise.resolve(null)
  const known = pagePictures.get(address)
  if (known) return known
  const looking = readPage(address)
  pagePictures.set(address, looking)
  return looking
}

async function readPage(address: string) {
  const stop = new AbortController()
  const timer = setTimeout(() => stop.abort(), 8000)
  try {
    const response = await fetch(address, { signal: stop.signal })
    if (!response.ok) return null
    return pictureInPage(await response.text(), address)
  } catch {
    // Without a network, or a page that takes too long, there is no picture.
    return null
  } finally {
    clearTimeout(timer)
  }
}
