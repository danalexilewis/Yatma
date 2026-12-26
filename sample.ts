import { addDays } from './calendar.ts'
import type { Project, Routine, Task, Workspace } from './schema.ts'
import { usualPreferences } from './schema.ts'

const HOUR = 60 * 60 * 1000

const admin: Routine = {
  id: 'admin',
  title: 'Admin',
  items: [
    { kind: 'activity', title: 'Mindfulness', minutes: 10, preparation: true },
    { kind: 'activity', title: 'Reprioritise', minutes: 5, preparation: true },
    { kind: 'activity', title: 'Clear email', minutes: 30, preparation: false },
  ],
}
const windDown: Routine = {
  id: 'wind-down',
  title: 'Wind down',
  items: [
    { kind: 'activity', title: 'Tidy the desk', minutes: 10, preparation: false },
    { kind: 'activity', title: 'Write tomorrow’s first task', minutes: 5, preparation: false },
  ],
}

function project(fields: Pick<Project, 'id' | 'title' | 'prefix' | 'color'> & Partial<Project>): Project {
  return { targetDate: null, description: '', archived: false, picture: null, bookmarks: [], ...fields }
}

function task(fields: Pick<Task, 'id' | 'code' | 'title' | 'position' | 'created'> & Partial<Task>): Task {
  return {
    projectId: null,
    notes: '',
    status: 'todo',
    quadrant: null,
    priority: null,
    estimate: null,
    actual: null,
    scheduledDate: null,
    dueDate: null,
    followUpOn: null,
    replied: false,
    todos: [],
    completed: null,
    cancelReason: '',
    picture: null,
    updated: fields.created,
    deleted: null,
    ...fields,
  }
}

// Two projects under way and a few loose ends, dated from today.
export function sampleWorkspace(today: string, now: number): Workspace {
  const created = now - 100 * HOUR
  return {
    projects: [
      project({
        id: 'studio',
        title: 'Garden studio',
        prefix: 'GAR',
        color: '#0B6D3C',
        targetDate: addDays(today, 40),
        description: 'Turn the shed into somewhere warm enough to work all year.',
      }),
      project({
        id: 'market',
        title: 'Spring market',
        prefix: 'SPR',
        color: '#A0522D',
        targetDate: addDays(today, 6),
        description: 'One stall, twelve kinds of seedling and a cash box.',
      }),
    ],
    tasks: [
      task({
        id: 'welcome',
        code: 'TSK-001',
        title: 'Open Focus and press play',
        notes: 'The clock counts down what each item was given. Pause it whenever you like.',
        position: 1,
        estimate: 5,
        scheduledDate: today,
        created,
      }),
      task({
        id: 'insulation',
        code: 'GAR-001',
        projectId: 'studio',
        title: 'Compare three quotes for insulation',
        position: 2,
        quadrant: 'do',
        priority: 'high',
        estimate: 90,
        scheduledDate: today,
        dueDate: addDays(today, 2),
        todos: [
          { text: 'Wool', done: true },
          { text: 'Cork', done: false },
          { text: 'Foam board', done: false },
        ],
        created,
      }),
      task({
        id: 'labels',
        code: 'SPR-001',
        projectId: 'market',
        title: 'Write labels for the tomato seedlings',
        position: 3,
        quadrant: 'do',
        estimate: 45,
        scheduledDate: today,
        created,
      }),
      task({
        id: 'stall',
        code: 'SPR-002',
        projectId: 'market',
        title: 'Pay for the stall',
        position: 4,
        quadrant: 'do',
        priority: 'high',
        estimate: 10,
        scheduledDate: addDays(today, -1),
        dueDate: addDays(today, 1),
        created,
      }),
      task({
        id: 'electrician',
        code: 'GAR-002',
        projectId: 'studio',
        title: 'Hear back from the electrician',
        notes: 'Asked about a second socket by the window.',
        position: 5,
        quadrant: 'delegate',
        followUpOn: today,
        created,
      }),
      task({
        id: 'heater',
        code: 'GAR-003',
        projectId: 'studio',
        title: 'Choose a heater',
        position: 6,
        quadrant: 'schedule',
        priority: 'medium',
        estimate: 30,
        created,
      }),
      task({
        id: 'dentist',
        code: 'TSK-002',
        title: 'Book the dentist',
        position: 7,
        priority: 'low',
        estimate: 10,
        created,
      }),
      task({
        id: 'chairs',
        code: 'GAR-004',
        projectId: 'studio',
        title: 'Look for a second-hand chair',
        position: 8,
        created,
      }),
      task({
        id: 'shed',
        code: 'GAR-005',
        projectId: 'studio',
        title: 'Empty the shed',
        position: 9,
        status: 'done',
        estimate: 120,
        actual: 175,
        completed: now - 30 * HOUR,
        created,
      }),
    ],
    days: [],
    entries: [],
    intervals: [],
    routines: [structuredClone(admin), structuredClone(windDown)],
    preferences: [{ ...usualPreferences, openingRoutineId: 'admin' }],
    changes: [],
  }
}
