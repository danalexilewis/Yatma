import 'expo-sqlite/localStorage/install'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { Platform } from 'react-native'
import { pictureInPage } from './cover.ts'
import { dayOf } from './format.ts'
import { sampleWorkspace } from './sample.ts'
import { readSaved } from './saved.ts'
import type { Workspace } from './schema.ts'
import { connect } from './services/yatma.service.ts'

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
