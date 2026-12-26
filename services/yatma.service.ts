import { checkYatma, yatmaContract, type ActionName, type Requests, type Results } from '../contracts.ts'
import { models, type Journal, type ModelFunctions } from '../data-access.ts'
import { MOST_CHANGES } from '../domains/history.domain.ts'
import type { Workspace } from '../schema.ts'
import { listTasks } from '../operations/list-tasks.ts'
import { viewTask } from '../operations/view-task.ts'
import { addTask } from '../operations/add-task.ts'
import { updateTask } from '../operations/update-task.ts'
import { sortTask } from '../operations/sort-task.ts'
import { scheduleTask } from '../operations/schedule-task.ts'
import { waitForReply } from '../operations/wait-for-reply.ts'
import { replyReceived } from '../operations/reply-received.ts'
import { completeTask } from '../operations/complete-task.ts'
import { reopenTask } from '../operations/reopen-task.ts'
import { cancelTask } from '../operations/cancel-task.ts'
import { listProjects } from '../operations/list-projects.ts'
import { viewProject } from '../operations/view-project.ts'
import { addProject } from '../operations/add-project.ts'
import { updateProject } from '../operations/update-project.ts'
import { openDay } from '../operations/open-day.ts'
import { viewDay } from '../operations/view-day.ts'
import { addToDay } from '../operations/add-to-day.ts'
import { addEntry } from '../operations/add-entry.ts'
import { moveEntry } from '../operations/move-entry.ts'
import { resizeEntry } from '../operations/resize-entry.ts'
import { laterEntry } from '../operations/later-entry.ts'
import { deferEntry } from '../operations/defer-entry.ts'
import { removeEntry } from '../operations/remove-entry.ts'
import { playEntry } from '../operations/play-entry.ts'
import { pauseEntry } from '../operations/pause-entry.ts'
import { finishEntry } from '../operations/finish-entry.ts'
import { takeBreak } from '../operations/take-break.ts'
import { listSuggestions } from '../operations/list-suggestions.ts'
import { setBudget } from '../operations/set-budget.ts'
import { finishReview } from '../operations/finish-review.ts'
import { listRoutines } from '../operations/list-routines.ts'
import { saveRoutine } from '../operations/save-routine.ts'
import { removeRoutine } from '../operations/remove-routine.ts'
import { loadRoutine } from '../operations/load-routine.ts'
import { readPreferences } from '../operations/read-preferences.ts'
import { updatePreferences } from '../operations/update-preferences.ts'
import { readLastChange } from '../operations/read-last-change.ts'
import { undoChange } from '../operations/undo-change.ts'

export const appService = {
  id: 'yatma:service',
  title: 'Yatma service',
  contract: yatmaContract,
  actions: {
    listTasks,
    viewTask,
    addTask,
    updateTask,
    sortTask,
    scheduleTask,
    waitForReply,
    replyReceived,
    completeTask,
    reopenTask,
    cancelTask,
    listProjects,
    viewProject,
    addProject,
    updateProject,
    openDay,
    viewDay,
    addToDay,
    addEntry,
    moveEntry,
    resizeEntry,
    laterEntry,
    deferEntry,
    removeEntry,
    playEntry,
    pauseEntry,
    finishEntry,
    takeBreak,
    listSuggestions,
    setBudget,
    finishReview,
    listRoutines,
    saveRoutine,
    removeRoutine,
    loadRoutine,
    readPreferences,
    updatePreferences,
    readLastChange,
    undoChange,
  },
}

export type YatmaService = { [K in ActionName]: (input: Requests[K]) => Results[K] }

// Changes nobody would think to undo.
const unremembered = ['openDay', 'finishReview', 'undoChange']

// Bind each operation to the workspace, granting it only the model functions it asked for.
// Every record it changes is noted first. If it refuses halfway, they are all put back. If it
// works, the note is kept so that it can be undone.
export function connect(data: Workspace): YatmaService {
  const journal: Journal = []
  const db = models(data, journal)

  function remember(label: string, at: number) {
    db.createChange({ label, at, rows: journal.slice() })
    for (const old of db.readChanges().slice(0, -MOST_CHANGES)) db.deleteChange(old.id)
  }

  // A new day starts with nothing to undo, because yesterday's plan can't be put back.
  function forget() {
    for (const change of db.readChanges()) db.deleteChange(change.id)
  }

  const entries = Object.entries(appService.actions).map(([name, action]) => {
    const granted = Object.fromEntries(
      action.uses.map((key: keyof ModelFunctions) => [key, db[key]]),
    )
    function run(input: { now?: number }) {
      journal.length = 0
      try {
        const result = action.run(granted as never, input as never)
        if (journal.length > 0 && name === 'openDay') forget()
        if (journal.length > 0 && !unremembered.includes(name)) remember(action.title, input.now ?? 0)
        return result
      } catch (error) {
        db.restoreRows(journal)
        throw error
      }
    }
    return [name, checkYatma(name as ActionName, run as never)]
  })
  return Object.fromEntries(entries) as YatmaService
}
