import type { Task, Workspace } from '../schema.ts'
import { tasksTable } from '../models/tasks.model.ts'
import { rows, type Note } from '../rows.ts'
export const modelId = 'tasks'
export const modelInfo = {
  domain: 'tasks',
  name: 'Tasks',
  record: 'Task',
  references: { projectId: 'projects.id' },
} as const
export const methods = {
  readTasks: 'Read',
  createTask: 'Create',
  updateTask: 'Update',
} as const

export function tasksModel(data: Workspace, note: Note) {
  const table = rows(data.tasks, tasksTable, 'That task is no longer here.', note)
  return {
    readTasks: () => table.read(),
    createTask: (fields: Omit<Task, 'id'>) => table.create(fields),
    updateTask: (id: string, changes: Partial<Omit<Task, 'id'>>) => table.update(id, changes),
  }
}
