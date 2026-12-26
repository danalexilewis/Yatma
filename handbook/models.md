# Models

**Eight kinds of record.** Times are milliseconds and days are written `2026-12-26`. `schema.ts` puts them together, and checks that nothing points at a missing record and that no more than one clock is running.

## Projects {#model:projects}

`prefix` starts the code of each task added to it.

## Tasks {#model:tasks}

`position` is its place in the list, lowest first. `estimate` is a guess, and `actual` is what it took.

## Days {#model:days}

One for each day that has a plan. Its id is the date.

## Entries {#model:entries}

One item in a day’s stack: a task, an activity or a break. `afterId` marks a break Yatma put in, and names the item it follows.

## Intervals {#model:intervals}

A stretch of time on one entry. It has no end while the clock runs.

## Routines {#model:routines}

A name and up to 20 items.

## Preferences {#model:preferences}

There is one, called `default`.

## Changes {#model:changes}

Each record as it was before one change. Undo puts them back.
