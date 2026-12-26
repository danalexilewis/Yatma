import { changesModel, type Restore } from './data-access/changes.data.ts'
import { daysModel } from './data-access/days.data.ts'
import { entriesModel } from './data-access/entries.data.ts'
import { intervalsModel } from './data-access/intervals.data.ts'
import { preferencesModel } from './data-access/preferences.data.ts'
import { projectsModel } from './data-access/projects.data.ts'
import { routinesModel } from './data-access/routines.data.ts'
import { tasksModel } from './data-access/tasks.data.ts'
import type { Change, Day, Entry, Interval, Preferences, Project, Routine, Task, Workspace } from './schema.ts'

// Collects how each record was before a change, so the change can be undone.
export type Journal = { table: Restore['table']; id: string; before: Record<string, unknown> | null }[]

// Every model function, flat, so an operation can be granted exactly the ones it uses.
export function models(data: Workspace, journal: Journal = []) {
  const noteFor = (table: Journal[number]['table']) => (id: string, before: Record<string, unknown> | null) => {
    journal.push({ table, id, before })
  }
  const projects = projectsModel(data, noteFor('projects'))
  const tasks = tasksModel(data, noteFor('tasks'))
  const days = daysModel(data, noteFor('days'))
  const entries = entriesModel(data, noteFor('entries'))
  const intervals = intervalsModel(data, noteFor('intervals'))
  const routines = routinesModel(data, noteFor('routines'))
  const preferences = preferencesModel(data, noteFor('preferences'))
  const changes = changesModel(data, noteFor)
  return {
    readProjects: () => projects.readProjects(),
    createProject: (fields: Omit<Project, 'id'>) => projects.createProject(fields),
    updateProject: (id: string, changes: Partial<Omit<Project, 'id'>>) => projects.updateProject(id, changes),
    readTasks: () => tasks.readTasks(),
    createTask: (fields: Omit<Task, 'id'>) => tasks.createTask(fields),
    updateTask: (id: string, changes: Partial<Omit<Task, 'id'>>) => tasks.updateTask(id, changes),
    readDays: () => days.readDays(),
    createDay: (fields: Day) => days.createDay(fields),
    updateDay: (id: string, changes: Partial<Omit<Day, 'id'>>) => days.updateDay(id, changes),
    readEntries: () => entries.readEntries(),
    createEntry: (fields: Omit<Entry, 'id'>) => entries.createEntry(fields),
    updateEntry: (id: string, changes: Partial<Omit<Entry, 'id'>>) => entries.updateEntry(id, changes),
    deleteEntry: (id: string) => entries.deleteEntry(id),
    readIntervals: () => intervals.readIntervals(),
    createInterval: (fields: Omit<Interval, 'id'>) => intervals.createInterval(fields),
    updateInterval: (id: string, changes: Partial<Omit<Interval, 'id'>>) => intervals.updateInterval(id, changes),
    correctInterval: (id: string, corrected: number | null) => intervals.correctInterval(id, corrected),
    deleteInterval: (id: string) => intervals.deleteInterval(id),
    readRoutines: () => routines.readRoutines(),
    createRoutine: (fields: Omit<Routine, 'id'>) => routines.createRoutine(fields),
    updateRoutine: (id: string, changes: Partial<Omit<Routine, 'id'>>) => routines.updateRoutine(id, changes),
    deleteRoutine: (id: string) => routines.deleteRoutine(id),
    readPreferences: () => preferences.readPreferences(),
    updatePreferences: (id: string, changes: Partial<Omit<Preferences, 'id'>>) => preferences.updatePreferences(id, changes),
    readChanges: () => changes.readChanges(),
    createChange: (fields: Omit<Change, 'id'>) => changes.createChange(fields),
    updateChange: (id: string, fields: Partial<Omit<Change, 'id'>>) => changes.updateChange(id, fields),
    restoreRows: (restores: Restore[]) => changes.restoreRows(restores),
    deleteChange: (id: string) => changes.deleteChange(id),
  }
}
export type ModelFunctions = ReturnType<typeof models>

export function operation<K extends keyof ModelFunctions, I, O>(
  uses: K[],
  run: (db: Pick<ModelFunctions, K>, input: I) => O,
) {
  return { uses, run }
}
