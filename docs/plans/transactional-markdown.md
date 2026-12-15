---
type: plan
id: plans-transactional-markdown
title: "Transactional Markdown workspaces"
status: mixed
summary: "Workspace transition to Markdown, recoverable file transactions, and device acceptance gaps."
tags:
  - yatma
  - markdown
  - storage
---

# Transactional Markdown workspaces

Planned 2026-12-15 · Markdown is the default local store · Device acceptance pending

## Outcome

Keep a task in a readable Markdown file that Yatma, another task app and a
text editor can all use. A person should be able to edit the file offline,
reopen Yatma and see the change. An agent should be able to reschedule 50
tasks in one recoverable operation. A failed write must never silently discard
an edit or publish half a batch to a cooperating reader.

**Scope update** — fresh workspaces only. Existing data migration and rollback were removed by request. Leave existing stores untouched.

**First delivery** — a local folder with real task files, a shared validator
and an executable two-task recovery demo. Run it without SQLite, a server or
credentials. Prove the format and protocol against disposable data before
connecting a live account.

**Destination** — replace local SQLite as the workspace store on native and web. Keep the existing Worker, event protocol, undo and unsent changes.
Cloud storage replacement, automatic merging of arbitrary simultaneous editor
writes and a new sync protocol are outside this plan. No index is required for
the first delivery.

## What exists today

- The [task guide](../task-data.md) and [example](../examples/repair-bike.md)
  propose a portable subset. They omit project links, order, deletion and
  other state. Importing that subset as a complete task would lose data.
- The [mutation writer](../../apps/mobile/src/application/mutations.ts)
  already separates reading, planning, committing and publishing. Core
  [plans and stamps](../../packages/core/src/batch.ts) events and
  [folds](../../packages/core/src/fold.ts) them into current state.
- [Local storage](../../apps/mobile/src/db/database.ts) loads history on
  commit, folds it and writes events and cached records together. Startup can
  use cached entities. [The schema](../../apps/mobile/src/db/schema.ts)
  also tracks unacknowledged events (no sequence number) and sync metadata.
  The JSONL export alone cannot restore all that metadata.
- [Browser coordination](storage-and-dx.md) already addresses competing tabs
  and failed hydration. Keep the account isolation and device acceptance
  gates in the [interface register](../internals/interfaces.md) and
  [private-alpha plan](private-alpha.md). Existing local edits touch these
  storage and schema paths. Recheck the current tree before implementation.

## Proposed contracts

| Boundary | Producer and consumer | Contract |
| --- | --- | --- |
| Task document | Editors and Yatma exchange `tasks/<taskId>.md` | One UTF-8 file per stable ID. YAML between initial standalone `---` lines, remaining Markdown is notes. Match path and ID. Rename the title inside the file. Keep checklist state in `todos`, so examples and checkboxes in prose stay prose. |
| Shared validator | Proposed `packages/core/src/taskDocument.ts` supplies editors and adapters | Decode parsed header and text using [Effect field schemas](../../packages/core/src/schemas.ts). Return a typed document or field diagnostics. Derive types and a Standard Schema adapter from the same definition. YAML parsing, file paths and I/O stay outside Effect-only core. |
| Workspace transaction | Existing mutation writer and sync engine call a proposed adapter under `apps/mobile/src/db/` | Read a recovered snapshot and revision, submit a batch against that revision, return committed folded state or conflict/recovery information. Reuse the writer's publication boundary. Include a stable operation ID for retry. Keep paths and locks out of UI and core. |
| History and sync | Local adapter exchanges existing events with [sync engine](../../apps/mobile/src/sync/engine.ts) and [push contract](../../packages/contracts/src/sync.ts) | Preserve event IDs, ordering, batches, undo data, acknowledgements, cursor, device identity and workspace binding. Advance the cursor together with the changes it covers. No new network API. |

**Format choice.** Keep the guide's v1 subset readable as interchange.
Specify a distinct version for full workspace documents before writing them.
Inventory every [Task field](../../packages/core/src/schemas.ts) as editable,
derived or protected. Include examples for blank notes, quoted dates,
explicit null, empty lists, project references, order and tombstones. Reject
duplicate YAML keys, unknown versions, invalid dates, duplicate IDs and paths
that escape the root. Report unsupported fields without rewriting the source.
Document whether comments and formatting survive a changed file. Leave
unchanged files byte-for-byte intact.

**Authority.** Markdown holds current editable task content. The proposed
private `.yatma/` directory holds a last-accepted baseline, revisions, recovery
records and, in the integrated app, event history and sync metadata. Other
tools can read a task without that directory. A folder copied without it
opens as a fresh import with no inherited account, undo or sync identity.

On open, refresh and before writes, compare files with the last accepted
baseline. Convert external changes to ordinary create/update commands before
applying incoming sync. Compare baseline, edited file and latest app state.
Accept disjoint changes, surface conflicting values and preserve both copies.
Treat a missing file as a decision to resolve, never an implicit synced
deletion. Require explicit delete/restore commands. A successful reconciliation
records the change once and advances the baseline in the same transaction.
Never overwrite a dirty file by replaying history on startup. Where history
exists, require the accepted state to agree with a fresh fold before publishing.

## How a batch commits

Single-file replacement is simpler and sufficient for independent saves.
It leaves a crash window between two replacements. Prefer a small redo
journal over versioned directories because editors need stable paths.
The following protocol is a design to test, informed by
[SQLite's discussion of write ordering](https://www.sqlite.org/atomiccommit.html).

1. Acquire the account/workspace lock. Recover pending operations before
   reads or writes. Check the expected revision and file hashes, validate
   the whole proposed state and reject stale plans.
2. Stage immutable after-images under `.yatma/transactions/<id>/` with a
   versioned manifest of relative paths, prior and target hashes, operations
   and revision. Include history segments and metadata when present. Persist
   and verify the staged bytes before recording a commit decision.
3. Publish a verifiable commit marker tied to the manifest. Before this point
   no live files change. After it, recovery must finish the operation. An
   ambiguous or corrupt decision blocks editing pending recovery.
4. Install from retained staged copies. Skip targets already at the new hash.
   Replace only expected prior content, including expected absence for creates.
   Preserve unexpected bytes and stop on conflict. Persist the revision and
   operation receipt, verify every target, then retire the journal safely.
   Retain enough evidence to distinguish completed cleanup from a pending
   operation. Publish once and release the lock.
5. On restart discard only provably uncommitted staging. Replay committed work
   idempotently, including after another crash during recovery. A committed
   operation awaiting recovery must never be retried as a fresh batch.

**Guarantee boundary.** Cooperating readers take the lock for a full snapshot
or use a previously published immutable view. They see all old or all new.
An arbitrary editor can see intermediate files or race a hash check. Support
editing between transactions and document this limit. Concurrent writers
requiring isolation must use the shared protocol. Process interruption and
power loss are separate tests. A successful file move alone proves neither
multi-file durability nor coordination.

## Delivery checklist

### First delivery — real files, isolated workspace

- [x] **T1 — Establish the storage guarantees.** No prerequisites. In proposed
  `spikes/transactional-markdown/`, probe exclusive locking, replacement,
  persistence ordering, process termination and disk-full behavior on a local
  folder. Record supported guarantees per host. Inspect Expo iOS and browser
  capabilities separately. The installed `expo-file-system@58.0.7` iOS
  `FileSystemPath.swift` removes an existing destination before an overwrite
  move. Do not treat [Expo move](https://docs.expo.dev/versions/v58.0.0/sdk/filesystem/)
  as atomic. Pass with a reproducible local-folder probe and an explicit list
  of unverified host guarantees. Unsupported hosts keep the workspace closed.
- [x] **T2 — Specify and test the document.** No prerequisites. Extend the
  guide and fixtures, implement the proposed core schema and a YAML codec
  outside core. Publish the field mapping, file editing rules and valid and
  invalid fixtures usable by another tool. Verify the existing example,
  full-state round trips, legacy dates, Unicode, multiline notes, duplicate
  keys, ID mismatch and unsupported versions. Lossy inputs must fail visibly.
- [x] **T3 — Implement the isolated transaction runner.** Requires T1, T2.
  Use the proposed spike with a real directory and deterministic fault
  injection. Test a two-task edit and a 50-task batch. Kill before and after
  the decision, between replacements, during replay and during cleanup.
  Reopen twice. Assert old state before commitment, complete new state after,
  one receipt and no mixed snapshot for cooperating readers. Corrupt staging,
  competing writers and exhausted space must yield a safe stop or recovery.
- [x] **T4 — Demonstrate interoperability.** Requires T3. Document a repeatable
  demo in the spike. Edit notes in a plain editor, reopen, reschedule two
  tasks together and inspect the Markdown independently. Show a conflicting
  edit, an invalid file and a missing file surviving without silent overwrite.
  Record commands, fixtures and observed results in the guide. This is the
  first usable deliverable and makes no changes to existing accounts.

### Integrate fresh workspaces

- [ ] **T5 — Prove supported app storage.** Requires T4. Run the recovery
  suite on installed iOS builds and supported browsers, including competing
  tabs, termination of the writing tab, denied access and quota exhaustion.
  Evaluate a native replacement primitive where needed. [OPFS](https://developer.mozilla.org/en-US/docs/Web/API/File_System_API/Origin_private_file_system)
  is hidden from users. Demonstrate a user-visible folder or label the route
  as import/export only. Reuse [Web Locks](https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API)
  for cooperating tabs. Record device/browser evidence and disable unsupported
  modes. A bundle build alone cannot pass this gate.
- [ ] **T6 — Integrate a new, opt-in workspace.** Requires T5 on the target
  host. Route hydration, mutation, undo, refresh and account changes through
  the adapter. Inventory [all entity kinds](../../apps/mobile/src/db/entities.ts).
  Define Markdown mappings for projects, pages, skills and day plans, and
  lossless storage for remaining records before enabling their writes.
  Test a task change that also changes Today, a project move, an undo and
  an account switch. Compare state with the same events folded in core.
- [ ] **T7 — Preserve history and sync.** Requires T6. Implement external
  edit reconciliation, immutable event segments, acknowledgements, export
  and remote merge through the same transaction path. Test offline edits,
  repeated delivery, restart during acknowledgement, a concurrent remote
  edit and a stale account session. Verify two-device convergence, unchanged
  IDs, no duplicate events, no skipped cursor range and no cross-account data.
- **T8 — Removed by request.** No migration or rollback of existing workspaces.
- [ ] **T9 — Release by verified host.** Requires T7. Run `pnpm test`,
  `pnpm -r typecheck`, `pnpm check:boundaries` and `pnpm check:specs`.
  Record fault tests, real device and multi-tab results, two-device sync,
  startup time and batch latency on representative folders. Update the
  README, task guide, interface register and private-alpha gates. Use one writable folder per account.

## Risks and decisions

Qualitative estimates for the proposed work, before mitigation.

| Risk | Likelihood | Impact | Mitigation and task | Remaining concern |
| --- | --- | --- | --- | --- |
| Host reorders writes or removes a target during replacement | High given iOS overwrite behavior | High, missing data | Capability probes and crash tests T1, T3, T5 | Power-loss guarantees depend on host primitives |
| Editor ignores lock and changes a file during commit | Medium with shared folders | High, lost edits | Baselines, conflict copies and explicit coordination T3–T4, T7 | Uncooperative writers can still race |
| Partial schema drops state or duplicates an external change | Medium given current subset | High, divergent history | Full mapping and fold parity T2, T6–T7 | Future versions need compatibility fixtures |
| Browser storage is private or access expires | High for OPFS visibility | Medium, no direct editing | Distinguish folder access from export T5 | Some browsers lack required APIs |

**No decision blocks T1–T4.** The working assumption is that direct editor
access between transactions is enough. If every unmodified editor must see an
atomic multi-file change, stable paths plus a journal cannot promise it.
Revisit snapshot-aware readers before integration in that case. Device acceptance is tracked separately from the requested default change. Defer indexing, continuous
watchers and distribution of a standalone validator until the fixture contract
is stable.

## Research notes

Accessed 2026-12-15. These sources inform the design. The tests above must
establish what Yatma can actually guarantee.

- [SQLite atomic commit](https://www.sqlite.org/atomiccommit.html) explains
  buffered writes, ordering and recovery. Its rollback journal differs from
  the proposed redo protocol.
- [Linux fsync](https://man7.org/linux/man-pages/man2/fsync.2.html) distinguishes
  flushing a file from persisting its directory entry. Check both in the local
  probe and verify equivalent guarantees separately on each platform.
- [Expo SDK 58 filesystem](https://docs.expo.dev/versions/v58.0.0/sdk/filesystem/)
  describes file operations available to the app. The overwrite finding comes
  from the installed iOS implementation.
- [MDN OPFS](https://developer.mozilla.org/en-US/docs/Web/API/File_System_API/Origin_private_file_system)
  and [Web Locks](https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API)
  inform browser folder visibility and the scope of tab coordination.

## Execution ledger

Independent assignments, no prerequisites for probes or schema design. Coordinator owns exports, dependencies, journal, integration and final checks.
- T2 domain owns packages/core/src/taskDocument.ts and spike codec.mjs and codec.test.mjs. Agreed v1/v2 parseTask(text) and printTask(record) use flat records including notes. Node tests and core typecheck.
- T5 browser probe owns spike browser.mjs. Standalone Playwright capability checks only, pending T4 for acceptance.

### Earlier isolated prototype results (before app cutover)

| Item | State | Evidence and outstanding gates |
| --- | --- | --- |
| T1–T4 | Verified for local prototype | [Commands and limits](../../spikes/transactional-markdown/README.md). Node 24.24.0 on macOS, directory lock contention, process kills before and after the decision, interrupted 50-task replay, repeated reads, malformed input, simulated ENOSPC and external conflicts. File and directory fsync worked. No physical power-loss test. |
| T5 | Partial | [Chromium probe](../../spikes/transactional-markdown/browser.mjs) on Chromium 160 verified two-file OPFS recovery after closing the writer, lock release, restart, denied storage and quota failure. OPFS is hidden. No permissioned external folder verified. The physical iPhone was offline in xctrace. Expo iOS overwrite remains unverified for safe replacement. No production host enabled. |
| T6–T7 | Isolated rehearsal only | [Managed tests](../../spikes/transactional-markdown/managed.test.mjs) exercise core commands, Today, project movement, task undo, external edits, account fencing, replay and offline outbox across two local directories. Full private history snapshots replace incremental segments in this prototype. App hydration, non-task document formats, complete undo, actual transports and two-device acceptance remain gated on T5. |
| T8 | Removed | Fresh workspaces only. |
| T9 | Pending host acceptance | Repository tests, typechecks, package boundaries and spec lint passed. No app release, latency comparison or default change. |

Next gate is a user-visible folder with verified replacement and recovery
on a supported host. Test interrupted installation on an installed iOS build
with a connected device and validate directory access across restarts on web.

### Fresh app cutover (supersedes host opt-in)
The app now uses [one local facade](../../apps/mobile/src/db/database.ts) for
fresh workspaces. Expo SQLite, the browser broker and the associated patch are
removed. There is no legacy import or fallback. Worker-side SQLite stays in scope
for remote sync only. This decision supersedes the earlier opt-in and host gates
for implementation. The acceptance gaps below still apply.

| Item | Delivered | Verified and remaining |
| --- | --- | --- |
| T5 | [Native files](../../apps/mobile/src/db/files.ts), [OPFS](../../apps/mobile/src/db/files.web.ts) and [redo journal](../../apps/mobile/src/db/journal.ts). Native uses backup moves to avoid destructive overwrite. | Fault injection on both file protocols, Chromium recovery probe and iOS export passed. Installed device, power loss and user-selected folder access remain unverified. |
| T6 | [Task reconciliation and generated views](../../apps/mobile/src/db/documents.ts) wired through app hydration and mutation. Project, page, skill and day documents are read-only. Other records remain in private event history. | [Browser tests](../../e2e/web/markdown.spec.ts) verified external title edits once across reloads and a cross-tab write followed by writer exit. Local UI tests exercised Today, undo, settings, tasks and JSONL export. |
| T7 | Sequence assignments, cursor and history share a transaction with Markdown changes. The app rewrites one private state snapshot instead of storing incremental segments. | Journal and sync tests pass. Live two-device sync and long-history filesystem performance remain open. |
| T8 | Removed by request | Existing databases are ignored and untouched. |
| T9 | Local default changed. No deployment. | 605 unit tests passed. The profiler now measures history decoding and folding only. It excludes filesystem I/O and Markdown conversion. |

The browser draft regression test now waits for the asynchronous save to reach
disk before reloading. Closing the app before a draft save commits can lose
unsaved typing. A transient pointer interception on the Tomorrow action passed
on a targeted rerun.

### Phone folder follow-up

Native Settings can link an empty folder for two-way task Markdown edits.
The private journal and app-side copies remain in place. Foreground refresh
reads external edits. Disconnect and wipe preserve external files. 608 tests
passed with mocked folder coverage, mobile typecheck passed and both native
bundles exported. Installed-device grants and provider recovery are unverified.
See [the next plan](local-tasks-durable-agents.md) for removal of cloud task
replication, shared-drive warnings, agent hosting and Git sessions.
