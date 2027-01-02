# Operations

**Everything Yatma can be asked to do.** Each checks its rules before it changes anything, and refuses with a sentence the screen can show.

### Tasks

## List tasks {#listTasks}

Open, waiting, done, cancelled, deleted or all, narrowed by day, due date or project, in the order you choose. Every word of a search must start a word in the title, code or notes.

## View task {#viewTask}

One task, with the time spent on it over every day.

## Add task {#addTask}

Gives it a code from its project, such as `GAR-006`, or `TSK-003` without one. The code never changes.

## Edit task {#updateTask}

Its title, notes, project, priority, estimate, due date, picture and steps.

## Sort task {#sortTask}

Puts it on the matrix, and moves it up the list beside others as pressing.

## Schedule task {#scheduleTask}

Gives it a day, or takes it off its day. Today puts it in the stack.

## Wait for reply {#waitForReply}

Puts it aside until somebody answers. It leaves today, and the review offers it on the day you chose.

## Reply received {#replyReceived}

Puts it at the top of the suggestions.

## Add several tasks {#addMany}

Several at once, each with its own day, length and time. One undo takes them all back.

## Tick a step {#tickStep}

Ticks one step, and changes nothing else.

## Pin to a time {#pinEntry}

Holds an item in the stack to a time, or lets it follow your order again.

## Move the rest to tomorrow {#deferRest}

Every task left goes to tomorrow with the time it has left. Activities and breaks left are taken off.

## Change reminders {#setNotices}

Whether to say when time is up, and when to invite you to review.

## Complete task {#completeTask}

Stops its clock if it is running.

## Reopen task {#reopenTask}

Clears how long it took.

## Cancel task {#cancelTask}

Keeps it, with a reason if you give one.

## Change several tasks {#changeTasks}

Gives them the same project, priority or day. If one can’t change, none do.

## Delete {#deleteTasks}

Puts tasks out of sight, with everything about them kept. Pause one that is being timed first.

## Bring back {#restoreTasks}

Brings them back as they were, with their day, their steps and their time.

### Projects

## List projects {#listProjects}

Active or archived, with [how each is getting on](domains.md#domain:projects).

## View project {#viewProject}

One project, with the same.

## Add project {#addProject}

Two projects can’t share a name. The first three letters start its tasks’ codes.

## Edit project {#updateProject}

Also archives it, or brings it back.

## Save bookmark {#saveBookmark}

Keeps a link. The same address again replaces the old one.

## Remove bookmark {#removeBookmark}

Takes it off the project.

### Today

## Open day {#openDay}

Runs once a day, when the app opens. The opening routine goes in first, then what came from yesterday.

## View today {#viewDay}

The stack with times, what is finished, and how full the day is.

## Add to today {#addToDay}

`place` is `now`, `next` or `end`. `before` puts it just before another item instead.

## Add activity or break {#addEntry}

Something for today only.

## Move item {#moveEntry}

Up, down, to the top or to the bottom.

## Place item {#placeEntry}

Just before another item, or at the end. Dragging uses this.

## Change minutes {#resizeEntry}

A break you resize becomes yours. Yatma stops moving it.

## Do later today {#laterEntry}

Moves it to the bottom. One that has run out needs more minutes first.

## Move to another day {#deferEntry}

Tomorrow keeps the time it has left. Pause it first.

## Take off today {#removeEntry}

A task goes back to the list. A break you remove stays away from that spot all day.

### Focus

## Start item {#playEntry}

Brings it to the top. What you were doing waits just below.

## Pause {#pauseEntry}

Stops the clock.

## Finish item {#finishEntry}

Finishes the task behind it too.

## Take a break {#takeBreak}

Starts one now.

## List time spent {#listTime}

Each stretch on a task, or on one item in a stack.

## Correct time spent {#correctTime}

Says how long a stretch really was. Sending `null` goes back to the clock.

## Change how long it took {#reportTime}

For a finished task, at any time.

### Review

## List suggestions {#listSuggestions}

[Why each is offered](domains.md#domain:review) comes with it.

## Place suggestion {#suggestTask}

Puts a task where you want it in the suggestions. One in today leaves the stack.

## Set time available {#setBudget}

Minutes free for tasks today. Usually eight hours.

## Finish review {#finishReview}

Notes that today’s plan has been looked over.

### Routines

## List routines {#listRoutines}

By name.

## Save routine {#saveRoutine}

Makes one, or changes one when given its id.

## Remove routine {#removeRoutine}

Days that already used it keep their items.

## Add routine to today {#loadRoutine}

Items marked as preparation go above the stack, and the rest below.

## Read preferences {#readPreferences}

How Yatma plans your day.

## Change preferences {#updatePreferences}

Send only what changes. Choosing a view with a sound turns it on.

## Set the sound {#setSound}

How loud it is, and whether it is off. Undo leaves this out, as you can hear what it does.

### History

## Read last change {#readLastChange}

What Undo would take back.

## List changes {#listChanges}

What was done today, for everything or for one task.

## Undo {#undoChanges}

One change or several together. [What changed later stays](domains.md#domain:history), and the reply names it.
