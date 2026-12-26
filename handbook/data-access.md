# Data Access

**The only code that changes the workspace.** Each model’s functions are built on `rows.ts`, which checks a record’s shape before storing it and notes how it was before.

```text
  Project 1 ──< Task 1 ──< Entry >── 1 Day
                             1
                             └──< Interval
```

## Projects {#data:projects}

Read, create and update. A project is archived, never deleted.

## Tasks {#data:tasks}

Read, create and update. A deleted task is only marked, so it can come back.

## Days {#data:days}

Read, create and update.

## Entries {#data:entries}

Read, create, update and delete. Only a break Yatma put in is deleted.

## Intervals {#data:intervals}

Read, create, update and delete. These aren’t noted for Undo, because time spent stays spent. A correction is noted, because somebody chose it. Undo deletes one only when it takes away the item it belongs to.

## Routines {#data:routines}

Read, create, update and delete.

## Preferences {#data:preferences}

Read and update.

## Changes {#data:changes}

Read, create, update and delete, and put a set of records back.
