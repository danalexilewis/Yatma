import type { Preferences, Workspace } from '../schema.ts'
import { preferencesTable } from '../models/preferences.model.ts'
import { rows, type Note } from '../rows.ts'
export const modelId = 'preferences'
export const modelInfo = {
  domain: 'routines',
  name: 'Preferences',
  record: 'Preferences',
  references: {},
} as const
export const methods = {
  readPreferences: 'Read',
  updatePreferences: 'Update',
} as const

export function preferencesModel(data: Workspace, note: Note) {
  const table = rows(data.preferences, preferencesTable, 'Your preferences are missing.', note)
  return {
    readPreferences: () => table.read(),
    updatePreferences: (id: string, changes: Partial<Omit<Preferences, 'id'>>) => table.update(id, changes),
  }
}
