import 'expo-sqlite/localStorage/install'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { sampleWorkspace } from './sample.ts'
import { workspace as workspaceSchema, type Workspace } from './schema.ts'
import { connect } from './services/yatma.service.ts'

// Today in the phone's own time zone, as 2026-12-26.
export function today() {
  const date = new Date()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return date.getFullYear() + '-' + month + '-' + day
}

// The time and the day, which nearly every request needs.
export function at() {
  return { now: Date.now(), today: today() }
}

// The workspace is saved as text on the phone, or in the browser, after every change. The
// line at the top of this file gives a phone the same localStorage a browser has.
const WORKSPACE = 'yatma.workspace'

function openWorkspace(): Workspace {
  const fresh = () => sampleWorkspace(today(), Date.now())
  try {
    const saved = localStorage.getItem(WORKSPACE)
    if (!saved) return fresh()
    return workspaceSchema.parse(JSON.parse(saved))
  } catch {
    // Some places have no storage, such as Strata's canvas. Yatma then starts afresh.
    return fresh()
  }
}

function save() {
  try {
    localStorage.setItem(WORKSPACE, JSON.stringify(workspace))
  } catch {
    // Without storage, the workspace lasts until the app closes.
  }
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
