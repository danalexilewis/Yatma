# Domains

**Seven concerns.** Each holds its rules as plain functions, with no clock.

```text
  Projects ◀── Tasks ──▶ Today ──▶ Focus
                 ▲         ▲
              Review    Routines          History watches them all
```

## Tasks {#domain:tasks}

**What there is to do.** The matrix has four boxes:

| | Soon | Not yet |
| --- | --- | --- |
| **Important** | Do | Schedule |
| **Less important** | Delegate | Eliminate |

A deleted task is not open, so it leaves the stack, the suggestions and its project’s count. Its code is never used again.

A task you sort joins the end of its box in the list, ahead of anything less pressing.

## Projects {#domain:projects}

**How each piece of work is getting on.** The first line that fits is the answer:

1. **No tasks yet**
2. **Complete**: nothing is open.
3. **Needs attention**: a date has passed.
4. **Due soon**: a date is within a week.
5. **Needs dates**
6. **On track**

## Today {#domain:today}

**One stack to work down.** `settle` puts the stack in order after every change:

1. Every open task scheduled for the day is there once.
2. A break follows each stretch of work as long as `workMinutes`, which is two hours at first. It never ends the day.
3. Items are numbered from 0, with pinned ones last.

`forecast` then says when each happens. A pinned item is placed by its time: whatever it lands on stops for it and carries on after. None goes ahead of the item being timed.

A break of your own starts the count again. One you removed doesn’t come back that day.

## Focus {#domain:focus}

**Counting time.** What somebody corrected counts instead of the clock. Each stretch of work is an interval with a start and an end, so the clock keeps time while the app is closed. One left running overnight stops when the item’s time was up.

Choosing a view with a sound turns the sound on, and Quiet turns it off. The sound belongs to the view and not to the clock, so it goes on while the clock is paused.

## Review {#domain:review}

**What might go in today.** In this order: a reply came, it is time to follow up, you took it off today, it is left over from the last week, or it is important with no day yet.

A task waiting on somebody is left alone until its day.

Once you drag the suggestions into an order, they keep it for the day. One that turns up later takes the place it would have had.

## Routines {#domain:routines}

Things done together. One of them can start each day.

## History {#domain:history}

**Undoing without losing later work.** The last 20 changes of the day, undone in any order, alone or together. `planUndo` decides what goes back:

1. A field goes back only if nothing has changed it since, even if it was changed away and back.
2. Fields that belong together go back together, such as whether a task is done and when.
3. Something new is taken away only if nobody has worked on it since, and nothing points at it.
4. The order of the stack goes back whole, or not at all.

What stays is named, so nobody has to guess. If nothing can go back, Undo refuses and says what changed.
