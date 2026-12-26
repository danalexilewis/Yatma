/// <reference types="node" />
import assert from 'node:assert/strict'
import { emptyWorkspace, workspace as workspaceSchema } from '../schema.ts'
import { connect } from '../services/yatma.service.ts'

export const MINUTE = 60 * 1000
export const HOUR = 60 * MINUTE
// A Wednesday.
export const today = '2026-12-23'
export const tomorrow = '2026-12-24'
export const now = Date.UTC(2026, 11, 23, 9)

// An open day with nothing in it, and a clock that moves on a second with every request.
export function start() {
  const data = emptyWorkspace()
  const service = connect(data)
  let clock = now
  const at = () => {
    clock += 1000
    return { now: clock, today }
  }
  const wait = (time: number) => {
    clock += time
  }
  service.openDay(at())
  const stack = () => service.viewDay(at()).stack.map((item) => item.entry.title)
  const entryId = (title: string) => {
    const found = service.viewDay(at()).stack.find((item) => item.entry.title === title)
    if (!found) throw Error('No ' + title + ' in the stack')
    return found.entry.id
  }
  const add = (title: string, scheduledDate: string | null = today, projectId: string | null = null) =>
    service.addTask({ ...at(), title, estimate: 30, scheduledDate, projectId }).id
  const addProject = (title: string) =>
    service.addProject({ ...at(), title, color: '#0B6D3C', targetDate: null, description: '' }).id
  const task = (taskId: string) => service.viewTask({ ...at(), taskId }).task
  const last = () => service.readLastChange({})!.id
  const undo = (...changeIds: string[]) => service.undoChanges({ ...at(), changeIds })
  // What has been stored must always be valid.
  const check = () => assert.doesNotThrow(() => workspaceSchema.parse(data))
  return { data, service, at, wait, stack, entryId, add, addProject, task, last, undo, check }
}
export type Started = ReturnType<typeof start>
