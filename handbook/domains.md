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
3. Items are numbered from 0.

A break of your own starts the count again. One you removed doesn’t come back that day.

## Focus {#domain:focus}

**Counting time.** Each stretch of work is an interval with a start and an end, so the clock keeps time while the app is closed. One left running overnight stops when the item’s time was up.

## Review {#domain:review}

**What might go in today.** In this order: a reply came, it is time to follow up, you took it off today, it is left over from the last week, or it is important with no day yet.

A task waiting on somebody is left alone until its day.

## Routines {#domain:routines}

Things done together. One of them can start each day.

## History {#domain:history}

The last 20 changes, undone in turn, so an older one never overwrites a newer one.
