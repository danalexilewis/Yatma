# Models

**Eight kinds of record.** Times are milliseconds and days are written `2026-12-26`. `schema.ts` puts them together, and checks that nothing points at a missing record and that no more than one clock is running.

## Projects {#model:projects}

`prefix` starts the code of each task added to it. `bookmarks` holds up to 30 links, and `picture` a web address.

## Tasks {#model:tasks}

`position` is its place in the list, lowest first. `estimate` is a guess, and `actual` is what it took. `deleted` says when it was deleted.

## Days {#model:days}

One for each day that has a plan. Its id is the date. `suggested` is the order you gave the suggestions.

## Entries {#model:entries}

One item in a day’s stack: a task, an activity or a break. `afterId` marks a break Yatma put in, and names the item it follows.

## Intervals {#model:intervals}

A stretch of time on one entry. It has no end while the clock runs. `corrected` is how long somebody says it was.

## Routines {#model:routines}

A name and up to 20 items.

## Preferences {#model:preferences}

There is one, called `default`. `volume` goes from 0 to 1. `muted` starts on, so nothing plays until you choose a sound. Light, dark and the colour aren’t here, because they belong to the device.

## Changes {#model:changes}

What one change did to each record, before and after, and why it was undone.

### Work saved earlier

A new field has a default, so older work still opens. `saved.ts` fills in what 1.0.0 didn’t keep about changes, and tests open workspaces that 1.0.0 and 1.1.0 saved.
