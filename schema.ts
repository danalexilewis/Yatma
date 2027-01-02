import { z } from 'zod'
import { changesTable } from './models/changes.model.ts'
import { daysTable } from './models/days.model.ts'
import { entriesTable } from './models/entries.model.ts'
import { intervalsTable } from './models/intervals.model.ts'
import { preferencesTable } from './models/preferences.model.ts'
import { projectsTable } from './models/projects.model.ts'
import { routinesTable } from './models/routines.model.ts'
import { tasksTable } from './models/tasks.model.ts'

export const tables = {
  projects: projectsTable,
  tasks: tasksTable,
  days: daysTable,
  entries: entriesTable,
  intervals: intervalsTable,
  routines: routinesTable,
  preferences: preferencesTable,
  changes: changesTable,
}

// Everything Yatma stores.
export const workspace = z
  .strictObject({
    projects: tables.projects.array(),
    tasks: tables.tasks.array(),
    days: tables.days.array(),
    entries: tables.entries.array(),
    intervals: tables.intervals.array(),
    routines: tables.routines.array(),
    preferences: tables.preferences.array().length(1),
    changes: tables.changes.array(),
  })
  .refine((data) => {
    const ids = (rows: { id: string }[]) => new Set(rows.map((row) => row.id))
    const projects = ids(data.projects)
    const tasks = ids(data.tasks)
    const days = ids(data.days)
    const entries = ids(data.entries)
    return (
      data.tasks.every((task) => task.projectId === null || projects.has(task.projectId)) &&
      data.entries.every((entry) => days.has(entry.dayId)) &&
      data.entries.every((entry) => entry.taskId === null || tasks.has(entry.taskId)) &&
      data.intervals.every((interval) => entries.has(interval.entryId))
    )
  }, 'Something points at a record that is not there')
  .refine((data) => {
    return data.intervals.filter((interval) => interval.ended === null).length <= 1
  }, 'Two clocks are running')

export type Workspace = z.infer<typeof workspace>
export type Project = z.infer<typeof tables.projects>
export type Task = z.infer<typeof tables.tasks>
export type Day = z.infer<typeof tables.days>
export type Entry = z.infer<typeof tables.entries>
export type Interval = z.infer<typeof tables.intervals>
export type Routine = z.infer<typeof tables.routines>
export type RoutineItem = Routine['items'][number]
export type Preferences = z.infer<typeof tables.preferences>
export type Change = z.infer<typeof tables.changes>
export type Quadrant = NonNullable<Task['quadrant']>
export type Priority = NonNullable<Task['priority']>
export type Scene = Preferences['scene']

export const usualPreferences: Preferences = {
  id: 'default',
  automaticBreaks: true,
  workMinutes: 120,
  breakMinutes: 5,
  defaultMinutes: 30,
  openingRoutineId: null,
  scene: 'quiet',
  volume: 0.5,
  muted: true,
  timeUpNotice: false,
  reviewAt: null,
}

export function emptyWorkspace(): Workspace {
  return {
    projects: [],
    tasks: [],
    days: [],
    entries: [],
    intervals: [],
    routines: [],
    preferences: [{ ...usualPreferences }],
    changes: [],
  }
}
