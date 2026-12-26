# Components

**Fifteen parts.** They take what they show as props and report taps through callbacks. None imports another. Shared drawings and controls live in `components/internal/`.

## StackRow {#ui:StackRow}

One item in today’s stack, with when it starts and ends. The one being timed is green and counts down.

## StackMenu {#ui:StackMenu}

Everything you can do with an item in the stack. It goes inside an open `StackRow`.

## AddToStack {#ui:AddToStack}

Writes a task, an activity or a break straight into today.

## AddTask {#ui:AddTask}

One line for a new task. It stays ready for the next one.

## TaskRow {#ui:TaskRow}

One task in a list. Tick it to finish it, or to open it again.

## LoadMeter {#ui:LoadMeter}

How much of the time you have is spoken for. It turns red when there is more work than time.

## SuggestionCard {#ui:SuggestionCard}

A task that might belong in today, and why.

## ProjectCard {#ui:ProjectCard}

A project, how it is getting on, and how many of its tasks are done.

## MatrixBoard {#ui:MatrixBoard}

Four boxes, and a tray for tasks nobody has sorted. Each box lights up when a chosen task can go there.

## FocusPlayer {#ui:FocusPlayer}

The clock and its buttons: five minutes less, play or pause, five minutes more, and finish. Its parts keep one height, so the buttons stay put from item to item.

## FinishCard {#ui:FinishCard}

Asks how long a task really took. The clock’s answer is filled in. You can finish without one.

## SceneChooser {#ui:SceneChooser}

Four views for behind Focus, all drawn in code.

## Checklist {#ui:Checklist}

The small steps inside a task.

## RoutineCard {#ui:RoutineCard}

A routine and what is in it.

## RoutineForm {#ui:RoutineForm}

Names a routine and lists its items.
