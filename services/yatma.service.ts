import { checkYatma, yatmaContract, type ActionName, type Requests, type Results } from '../contracts.ts'
import { models, type Journal, type ModelFunctions } from '../data-access.ts'
import { aboutResult, MOST_CHANGES, whatChanged } from '../domains/history.domain.ts'
import type { Workspace } from '../schema.ts'
import { addMany } from '../operations/add-many.ts'
import { tickStep } from '../operations/tick-step.ts'
import { pinEntry } from '../operations/pin-entry.ts'
import { deferRest } from '../operations/defer-rest.ts'
import { setNotices } from '../operations/set-notices.ts'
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
import { changeTasks } from '../operations/change-tasks.ts'
import { deleteTasks } from '../operations/delete-tasks.ts'
import { restoreTasks } from '../operations/restore-tasks.ts'
import { listProjects } from '../operations/list-projects.ts'
import { viewProject } from '../operations/view-project.ts'
import { addProject } from '../operations/add-project.ts'
import { updateProject } from '../operations/update-project.ts'
import { saveBookmark } from '../operations/save-bookmark.ts'
import { removeBookmark } from '../operations/remove-bookmark.ts'
import { openDay } from '../operations/open-day.ts'
import { viewDay } from '../operations/view-day.ts'
import { addToDay } from '../operations/add-to-day.ts'
import { addEntry } from '../operations/add-entry.ts'
import { moveEntry } from '../operations/move-entry.ts'
import { placeEntry } from '../operations/place-entry.ts'
import { resizeEntry } from '../operations/resize-entry.ts'
import { laterEntry } from '../operations/later-entry.ts'
import { deferEntry } from '../operations/defer-entry.ts'
import { removeEntry } from '../operations/remove-entry.ts'
import { playEntry } from '../operations/play-entry.ts'
import { pauseEntry } from '../operations/pause-entry.ts'
import { finishEntry } from '../operations/finish-entry.ts'
import { takeBreak } from '../operations/take-break.ts'
import { listTime } from '../operations/list-time.ts'
import { correctTime } from '../operations/correct-time.ts'
import { reportTime } from '../operations/report-time.ts'
import { listSuggestions } from '../operations/list-suggestions.ts'
import { suggestTask } from '../operations/suggest-task.ts'
import { setBudget } from '../operations/set-budget.ts'
import { finishReview } from '../operations/finish-review.ts'
import { listRoutines } from '../operations/list-routines.ts'
import { saveRoutine } from '../operations/save-routine.ts'
import { removeRoutine } from '../operations/remove-routine.ts'
import { loadRoutine } from '../operations/load-routine.ts'
import { readPreferences } from '../operations/read-preferences.ts'
import { updatePreferences } from '../operations/update-preferences.ts'
import { setSound } from '../operations/set-sound.ts'
import { readLastChange } from '../operations/read-last-change.ts'
import { listChanges } from '../operations/list-changes.ts'
import { undoChanges } from '../operations/undo-changes.ts'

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
    changeTasks,
    deleteTasks,
    restoreTasks,
    listProjects,
    viewProject,
    addProject,
    updateProject,
    saveBookmark,
    removeBookmark,
    openDay,
    viewDay,
    addToDay,
    addEntry,
    moveEntry,
    placeEntry,
    resizeEntry,
    laterEntry,
    deferEntry,
    removeEntry,
    playEntry,
    pauseEntry,
    finishEntry,
    takeBreak,
    listTime,
    correctTime,
    reportTime,
    listSuggestions,
    suggestTask,
    setBudget,
    finishReview,
    listRoutines,
    saveRoutine,
    removeRoutine,
    loadRoutine,
    readPreferences,
    updatePreferences,
    setSound,
    readLastChange,
    listChanges,
    undoChanges,
    addMany,
    tickStep,
    pinEntry,
    deferRest,
    setNotices,
  },
}

export type YatmaService = { [K in ActionName]: (input: Requests[K]) => Results[K] }

// Changes nobody would think to undo.
const unremembered = ['openDay', 'finishReview', 'setSound', 'setNotices', 'undoChanges']

// Bind each operation to the workspace, granting it only the model functions it asked for.
// Every record it changes is noted first. If it refuses halfway, they are all put back. If it
// works, the note is kept so that it can be undone.
export function connect(data: Workspace): YatmaService {
  const journal: Journal = []
  const db = models(data, journal)

  function remember(label: string, about: string, at: number) {
    const rows = whatChanged(journal, data)
    // Doing something that changed nothing, such as saving a form as it was, isn't a change.
    if (rows.every((row) => row.before && Object.keys(row.before).every((name) => name === 'updated'))) return
    db.createChange({ label, about, at, rows, undone: null })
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
        if (journal.length > 0 && !unremembered.includes(name)) {
          remember(action.title, aboutResult(result), input.now ?? 0)
        }
        return result
      } catch (error) {
        // Putting a record back is noted too, so this works from a copy.
        db.restoreRows(journal.toReversed().map(({ table, id, before }) => ({ table, id, fields: before })))
        throw error
      }
    }
    return [name, checkYatma(name as ActionName, run as never)]
  })
  return Object.fromEntries(entries) as YatmaService
}
