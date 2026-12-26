import type { Project, Workspace } from '../schema.ts'
import { projectsTable } from '../models/projects.model.ts'
import { rows, type Note } from '../rows.ts'
export const modelId = 'projects'
export const modelInfo = {
  domain: 'projects',
  name: 'Projects',
  record: 'Project',
  references: {},
} as const
export const methods = {
  readProjects: 'Read',
  createProject: 'Create',
  updateProject: 'Update',
} as const

export function projectsModel(data: Workspace, note: Note) {
  const table = rows(data.projects, projectsTable, 'That project is no longer here.', note)
  return {
    readProjects: () => table.read(),
    createProject: (fields: Omit<Project, 'id'>) => table.create(fields),
    updateProject: (id: string, changes: Partial<Omit<Project, 'id'>>) => table.update(id, changes),
  }
}
