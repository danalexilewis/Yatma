import { z } from 'zod'
import { compileContract, type ContractDef } from '@eddy-works/never-rest/contract'
import { tables } from './schema.ts'

const { projects: project, tasks: task, days: dayRow, entries: entry, routines: routine } = tables
const { preferences, changes: change, intervals: interval } = tables

const id = z.string().min(1)
const day = z.iso.date()
const count = z.int().min(0)
const minutes = entry.shape.minutes
// The caller says what time and what day it is, so a rule never depends on a hidden clock.
const when = { now: z.int(), today: day }

const taskRow = z.strictObject({
  task,
  project: project.nullable(),
  // Whether it is in today's stack.
  inToday: z.boolean(),
})
const taskView = taskRow.extend({
  // Milliseconds spent on it, over every day.
  worked: count,
  running: z.boolean(),
})
const projectRow = z.strictObject({
  project,
  health: z.enum(['No tasks yet', 'Complete', 'Needs attention', 'Due soon', 'Needs dates', 'On track']),
  open: count,
  done: count,
})
const placed = z.strictObject({
  entry,
  task: task.nullable(),
  project: project.nullable(),
  // Milliseconds spent, and left.
  worked: count,
  left: count,
  running: z.boolean(),
  // When it starts and ends if you work straight down the stack.
  starts: z.int(),
  ends: z.int(),
  // The pinned item that interrupts it, if one does.
  stops: z.string().nullable(),
})
const dayView = z.strictObject({
  day: dayRow,
  stack: placed.array(),
  finished: z.strictObject({ entry, worked: count }).array(),
  running: id.nullable(),
  load: z.strictObject({ planned: count, budget: count, left: z.int() }),
})
const suggestion = taskRow.extend({ why: z.enum(['reply', 'followUp', 'returned', 'carryover', 'priority']) })
const lastChange = change.pick({ id: true, label: true, about: true, at: true }).nullable()
const pastChange = change.pick({ id: true, label: true, about: true, at: true, undone: true })
const taskIds = z.array(id).min(1).max(500)
// Leaving a picture out keeps the one there is.
const picture = task.shape.picture.unwrap().optional()

const taskFields = z.strictObject({
  title: task.shape.title,
  notes: task.shape.notes,
  projectId: task.shape.projectId,
  priority: task.shape.priority,
  estimate: task.shape.estimate,
  dueDate: task.shape.dueDate,
  todos: task.shape.todos,
  picture,
})
const projectFields = z.strictObject({
  title: project.shape.title,
  color: project.shape.color,
  targetDate: project.shape.targetDate,
  description: project.shape.description,
  picture,
})

function route<I extends z.ZodType, O extends z.ZodType>(name: string, body: I, output: O) {
  return { method: 'POST', path: '/yatma/' + name, body, output, errors: { rejected: 422 } } as const
}

// Yatma's service, as a Never-rest contract. The app calls it in-process; the same routes
// could serve REST or MCP callers without change.
export const yatmaContract = {
  listTasks: route(
    'listTasks',
    z.strictObject({
      today: day,
      show: z.enum(['open', 'waiting', 'done', 'cancelled', 'all', 'deleted']),
      // Null finds the tasks without a project.
      projectId: id.nullable().optional(),
      scheduled: z.enum(['today', 'thisWeek', 'nextWeek', 'later']).optional(),
      due: z.enum(['today', 'upcoming', 'overdue', 'undated']).optional(),
      sort: z.enum(['yours', 'priority', 'title', 'scheduled', 'due', 'updated']).optional(),
      query: z.string().max(100).optional(),
    }),
    taskRow.array(),
  ),
  viewTask: route('viewTask', z.strictObject({ ...when, taskId: id }), taskView),
  addTask: route(
    'addTask',
    z.strictObject({
      ...when,
      title: task.shape.title,
      projectId: id.nullable().optional(),
      estimate: minutes.nullable().optional(),
      scheduledDate: day.nullable().optional(),
    }),
    task,
  ),
  updateTask: route('updateTask', taskFields.extend({ ...when, taskId: id }), task),
  sortTask: route('sortTask', z.strictObject({ ...when, taskId: id, quadrant: task.shape.quadrant }), task),
  scheduleTask: route('scheduleTask', z.strictObject({ ...when, taskId: id, day: day.nullable() }), task),
  waitForReply: route('waitForReply', z.strictObject({ ...when, taskId: id, day }), task),
  replyReceived: route('replyReceived', z.strictObject({ ...when, taskId: id }), task),
  completeTask: route('completeTask', z.strictObject({ ...when, taskId: id, actual: minutes.optional() }), task),
  reopenTask: route('reopenTask', z.strictObject({ ...when, taskId: id }), task),
  cancelTask: route(
    'cancelTask',
    z.strictObject({ ...when, taskId: id, reason: task.shape.cancelReason.optional() }),
    task,
  ),
  changeTasks: route(
    'changeTasks',
    // Only what is given changes.
    z.strictObject({
      ...when,
      taskIds,
      projectId: id.nullable().optional(),
      priority: task.shape.priority.optional(),
      day: day.nullable().optional(),
    }),
    task.array(),
  ),
  deleteTasks: route('deleteTasks', z.strictObject({ ...when, taskIds }), task.array()),
  restoreTasks: route('restoreTasks', z.strictObject({ ...when, taskIds }), task.array()),

  addMany: route(
    'addMany',
    z.strictObject({
      ...when,
      items: z
        .array(
          z.strictObject({
            title: task.shape.title,
            estimate: minutes.nullable().optional(),
            scheduledDate: day.nullable().optional(),
            pinnedAt: z.int().nullable().optional(),
          }),
        )
        .min(1)
        .max(50),
    }),
    task.array(),
  ),
  tickStep: route('tickStep', z.strictObject({ ...when, taskId: id, place: count, done: z.boolean() }), task),

  listProjects: route(
    'listProjects',
    z.strictObject({ today: day, archived: z.boolean().optional() }),
    projectRow.array(),
  ),
  viewProject: route('viewProject', z.strictObject({ today: day, projectId: id }), projectRow),
  addProject: route('addProject', projectFields.extend(when), project),
  updateProject: route(
    'updateProject',
    projectFields.extend({ ...when, projectId: id, archived: z.boolean() }),
    project,
  ),
  saveBookmark: route(
    'saveBookmark',
    // Without a title, it is called after its site.
    z.strictObject({ ...when, projectId: id, title: z.string().max(200), url: z.string().max(2048) }),
    project,
  ),
  removeBookmark: route('removeBookmark', z.strictObject({ ...when, projectId: id, url: z.string() }), project),

  openDay: route('openDay', z.strictObject(when), dayRow),
  viewDay: route('viewDay', z.strictObject(when), dayView),
  addToDay: route(
    'addToDay',
    z.strictObject({ ...when, taskId: id, place: z.enum(['now', 'next', 'end']), before: id.optional() }),
    entry,
  ),
  addEntry: route(
    'addEntry',
    z.strictObject({
      ...when,
      kind: z.enum(['activity', 'break']),
      title: entry.shape.title,
      minutes,
      pinnedAt: z.int().nullable().optional(),
    }),
    entry,
  ),
  moveEntry: route('moveEntry', z.strictObject({ ...when, entryId: id, to: z.enum(['up', 'down', 'top', 'bottom']) }), entry),
  // Before null, it goes to the end.
  placeEntry: route('placeEntry', z.strictObject({ ...when, entryId: id, before: id.nullable() }), entry),
  resizeEntry: route('resizeEntry', z.strictObject({ ...when, entryId: id, minutes }), entry),
  laterEntry: route('laterEntry', z.strictObject({ ...when, entryId: id, minutes: minutes.optional() }), entry),
  pinEntry: route('pinEntry', z.strictObject({ ...when, entryId: id, pinnedAt: z.int().nullable() }), entry),
  deferRest: route('deferRest', z.strictObject(when), task.array()),
  deferEntry: route('deferEntry', z.strictObject({ ...when, entryId: id, day }), task),
  removeEntry: route('removeEntry', z.strictObject({ ...when, entryId: id }), entry),

  playEntry: route('playEntry', z.strictObject({ ...when, entryId: id }), entry),
  pauseEntry: route('pauseEntry', z.strictObject(when), entry),
  finishEntry: route('finishEntry', z.strictObject({ ...when, entryId: id, actual: minutes.optional() }), entry),
  takeBreak: route('takeBreak', z.strictObject({ ...when, minutes: minutes.optional() }), entry),
  listTime: route(
    'listTime',
    z.strictObject({ ...when, taskId: id.optional(), entryId: id.optional() }),
    // `lasted` is milliseconds.
    z.strictObject({ interval, lasted: count }).array(),
  ),
  correctTime: route(
    'correctTime',
    z.strictObject({ ...when, intervalId: id, minutes: z.int().min(0).max(1440).nullable() }),
    interval,
  ),
  reportTime: route('reportTime', z.strictObject({ ...when, taskId: id, minutes: minutes.nullable() }), task),

  listSuggestions: route('listSuggestions', z.strictObject({ today: day }), suggestion.array()),
  suggestTask: route('suggestTask', z.strictObject({ ...when, taskId: id, before: id.nullable() }), task),
  setBudget: route('setBudget', z.strictObject({ ...when, minutes: dayRow.shape.budget }), dayRow),
  finishReview: route('finishReview', z.strictObject(when), dayRow),

  listRoutines: route('listRoutines', z.strictObject({}), routine.array()),
  saveRoutine: route(
    'saveRoutine',
    // Without an id, it makes a new routine.
    z.strictObject({ ...when, routineId: id.optional(), title: routine.shape.title, items: routine.shape.items }),
    routine,
  ),
  removeRoutine: route('removeRoutine', z.strictObject({ ...when, routineId: id }), routine),
  loadRoutine: route('loadRoutine', z.strictObject({ ...when, routineId: id }), entry.array()),
  readPreferences: route('readPreferences', z.strictObject({}), preferences),
  updatePreferences: route(
    'updatePreferences',
    preferences
      .omit({ id: true, volume: true, muted: true, timeUpNotice: true, reviewAt: true })
      .partial()
      .extend(when),
    preferences,
  ),
  setSound: route(
    'setSound',
    z.strictObject({
      ...when,
      volume: preferences.shape.volume.unwrap().optional(),
      muted: preferences.shape.muted.unwrap().optional(),
    }),
    preferences,
  ),

  setNotices: route(
    'setNotices',
    z.strictObject({
      ...when,
      timeUpNotice: preferences.shape.timeUpNotice.unwrap().optional(),
      reviewAt: preferences.shape.reviewAt.unwrap().optional(),
    }),
    preferences,
  ),

  readLastChange: route('readLastChange', z.strictObject({}), lastChange),
  listChanges: route('listChanges', z.strictObject({ taskId: id.optional() }), pastChange.array()),
  undoChanges: route(
    'undoChanges',
    z.strictObject({ ...when, changeIds: z.array(id).min(1), reason: z.string().trim().max(300).optional() }),
    // `kept` names what was changed later, and so stays as it is.
    z.strictObject({ undone: id.array(), kept: z.string().array() }),
  ),
} satisfies ContractDef

export type ActionName = keyof typeof yatmaContract
export type Requests = { [K in ActionName]: z.infer<(typeof yatmaContract)[K]['body']> }
export type Results = { [K in ActionName]: z.infer<(typeof yatmaContract)[K]['output']> }

const compiled = compileContract(yatmaContract)

// Check a call at both ends: the input against the route's body, the result against its output.
export function checkYatma<K extends ActionName>(key: K, run: (input: Requests[K]) => Results[K]) {
  const { body, output } = compiled.routes[key].route
  return (input: z.input<(typeof yatmaContract)[K]['body']>): Results[K] => {
    const parsed = body.parse(input) as Requests[K]
    return output.parse(run(parsed)) as Results[K]
  }
}
