# Components

**Twenty-seven parts.** They take what they show as props and report taps through callbacks. None imports another. Shared drawings and controls live in `components/internal/`.

## StackRow {#ui:StackRow}

One item in today’s stack, with when it starts and ends. The one being timed is green and counts down. Drag it by the dots, or press them for its options. Swipe it for quick buttons. With the keyboard, the up and down arrows move it.

## StackMenu {#ui:StackMenu}

Everything you can do with an item in the stack. It goes inside an open `StackRow`.

## AddToStack {#ui:AddToStack}

Writes a task, an activity or a break straight into today.

## AddTask {#ui:AddTask}

One line for a new task. It stays ready for the next one.

## TaskRow {#ui:TaskRow}

One task in a list. Tick it to finish it, or to open it again. While you choose several, the whole row is a box to tick.

## LoadMeter {#ui:LoadMeter}

How much of the time you have is spoken for. It turns red when there is more work than time.

## SuggestionCard {#ui:SuggestionCard}

A task that might belong in today, and why. It drags and swipes like a `StackRow`.

## PlannedCard {#ui:PlannedCard}

A task already in today, in the review. It drags and swipes too.

## MoveMenu {#ui:MoveMenu}

Every place a drag can put a task in the review, as buttons.

## TaskFilters {#ui:TaskFilters}

Narrows the task list and puts it in order. It stays folded away until asked for.

## BulkBar {#ui:BulkBar}

What to do with the tasks you have chosen. It stays at the foot of the screen.

## TimeList {#ui:TimeList}

Each stretch of time spent on something, with a way to correct it.

## ChangeList {#ui:ChangeList}

What was done lately, newest first. What was undone stays, with why.

## Bookmarks {#ui:Bookmarks}

Links kept with a project.

## ProjectCard {#ui:ProjectCard}

A project, how it is getting on, and how many of its tasks are done.

## MatrixBoard {#ui:MatrixBoard}

Four boxes, and a tray for tasks nobody has sorted. Each box lights up when a chosen task can go there.

## FocusPlayer {#ui:FocusPlayer}

The clock and its buttons: five minutes less, play or pause, five minutes more, and finish. In a wide window it lists everything that comes next. Its parts keep one height, so the buttons stay put from item to item.

## FinishedNote {#ui:FinishedNote}

Says a task is finished, and offers to change how long it took.

## BrainDump {#ui:BrainDump}

Several things written at once, one to a line, with what Yatma read from each. Only ticked lines are added.

## SceneChooser {#ui:SceneChooser}

Four views for behind Focus, all drawn in code.

## SoundControls {#ui:SoundControls}

Turns the sound behind Focus off and on, and sets how loud it is. It says so when a browser is waiting for a press, or when the sound can’t play.

## LookChooser {#ui:LookChooser}

Light, dark or the same as the device, and eight colours.

## SettingsMenu {#ui:SettingsMenu}

The parts of the settings: a list at the side, or a row of choices on a phone.

## SideMenu {#ui:SideMenu}

The way around in a wide window, instead of the tabs. On a tablet it has icons with a small word beneath.

## Jump {#ui:Jump}

Goes straight to a task, a project or a part of Yatma. Type some of its name, then choose with the arrow keys or a tap. **⌘K** or **Ctrl K** opens it.

## Checklist {#ui:Checklist}

The small steps inside a task.

## RoutineCard {#ui:RoutineCard}

A routine and what is in it.

## RoutineForm {#ui:RoutineForm}

Names a routine and lists its items.

### Shared parts

| File | What it does |
| --- | --- |
| `Drag.tsx` | `DragPage` is a page whose rows drag. `DragList` and `DragRow` mark what moves, and `DragHandle` is what you hold. Escape lets go |
| `SwipeRow.tsx` | Shows a row’s quick buttons. A swipe does nothing until you choose one |
| `look.tsx` | `useColors` and `useStyles` give a part its colours. `LookOf` draws what is inside it in one look |
| `Gone.tsx` | What a link to something missing shows, with a way on |
| `Cover.tsx` | A task’s or project’s picture. The order is in `cover.ts` |

Everything a drag or a swipe can do is also a button.
