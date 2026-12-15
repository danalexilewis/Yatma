# Transactional Markdown folder

Experimental Node 24 implementation for fresh, disposable local folders.
Requires the repository dependencies, pnpm and a `flock` executable that
supports inherited file descriptors. Tested on macOS with Homebrew flock.
From the repository root run

```sh
pnpm install
cd spikes/transactional-markdown
pnpm install --ignore-workspace --frozen-lockfile
node demo.mjs
node --test *.test.mjs
node browser.mjs
```

The demo prints a temporary directory and leaves it available for inspection.
It creates two tasks, appends a note outside the writer, rejects a stale batch,
then reschedules both tasks without losing the note. Edit either file and run
`node workspace.mjs /path/to/folder` to recover and inspect the snapshot.
The browser probe uses a disposable local origin and requires Playwright Chromium.

## Writing from another tool

Call `transact(root)` from [workspace.mjs](workspace.mjs) for the current
revision and records. Pass a JSON file as the second CLI argument or call
`transact(root, { id, revision, records })`. Supply a unique operation ID
(1–80 ASCII letters, numbers, hyphens or underscores), the revision you read
and an array of complete replacement records for just the tasks being changed.
Retry with the identical request and ID. Omission never deletes a task.
The [field guide](../../docs/task-data.md) describes the two document versions.

The writer locks the directory, validates before touching live files and
renames a checksummed manifest containing the new bytes from stage to pending.
That rename commits the decision. Reopening replays pending changes before
returning a snapshot. The inventory tracks expected task IDs. Completed
manifests become receipts. An invalid file, missing tracked task or unexpected
third version during replay blocks the operation. Preserve the folder,
including hidden files, before manual repair. Restore the expected file bytes
from a known copy and reopen. Never discard a pending decision to force a retry.

## Yatma event rehearsal

[managed.mjs](managed.mjs) exposes a separate writer for fresh folders.
[Its tests](managed.test.mjs) show binding a folder to an owner, origin and
device, applying commands, editing files, refreshing, undoing a task change
and exchanging ordered event echoes between folders. Use only that writer for
managed changes. Refresh external edits before submitting new commands.
The harness stores full event snapshots in private receipts and inventory,
so storage grows quickly. It exercises core logic without talking to a Worker.
Do not put credentials in the binding.

The lock coordinates participating processes only. Edit between transactions.
This prototype cannot prevent races with arbitrary editors, guarantee power-loss
durability, recover arbitrary metadata corruption or isolate malicious processes.
The test suite kills processes and simulates a full disk. Chromium quota failure
is tested separately. No production app uses this backend yet.
