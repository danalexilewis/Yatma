---
type: plan
id: plans-sqlite-agent-runs
title: "SQLite for long-running agent work"
status: mixed
summary: "Native SQLite run recovery and receipt reconciliation design with desktop reference evidence."
tags:
  - yatma
  - sqlite
  - agent-runs
---

# SQLite for long-running agent work

Planned 2026-12-15 · Proposed

## Outcome and scope

Yatma can close and reopen during an agent job and recover what was requested, which steps completed, and what still needs attention. Use SQLite for the durable state of **long-running agent runs**. Keep tasks and handbook as Markdown and retain JSONL for ordinary local conversation recovery and portable agent history. This is a scoped change to the local agent journal plan. For long-running work, it replaces that plan’s custom JSONL checkpoint and archive design. It leaves the existing workspace file store and never-rest facade in place.

Start with an opt-in native iOS and Android slice. Use a scripted job to exercise every interruption and an allowed OpenRouter model to verify ordinary foreground execution through the facade. Connect Grok Bot after its native transport checks, treating a routine acknowledgement as acceptance. SQLite restores state when Yatma runs again. Foreground models still need an active runner. Grok Bot or another supported hosted executor can continue after dispatch while Yatma is closed. Background scheduling, multi-device execution and automatic import of hosted results are separate milestones.

## Current state

- [Agent journal storage](../../apps/mobile/src/db/agentJournal.ts) validates and replays every committed JSONL record. [Database operations](../../apps/mobile/src/db/database.ts) commit a local tool edit and its applied receipt together through the [workspace transaction writer](../../apps/mobile/src/db/journal.ts). Conversation can resume an interrupted attempt with tools disabled. Custom JSONL segment rollover was explored and withdrawn.
- The conversation contract and its local client are part of the broader local Conversation work, outside this PR. [Workspace tools](../../packages/contracts/src/workspace.ts) validate actions and go through the device writer. [The Markdown cutover](transactional-markdown.md) retired SQLite as the native and web workspace store. Reintroducing Expo SQLite for agent runs does not move tasks, handbook or existing chat history back into a database.
- The Grok Bot plan records a verified macOS webhook and reply. Installed-device transport and result retrieval remain separate checks. OpenRouter everyday chat retains the existing two-model allowlist.

## Storage ownership and recovery

| Data | Owner and location |
| --- | --- |
| Tasks, handbook, chat messages and applied edit receipts | Existing file-backed workspace. The applied receipt and its edit remain one recoverable commit. |
| Long-running job intent, state transitions, attempts, retained provider handles and results awaiting review | One SQLite database per workspace in app-private native storage. Stable IDs link to workspace entities. Credentials use the platform credential store. Keep chat text in existing history when a reference suffices. |
| Portable history | Versioned JSONL export under the workspace folder or by user choice. Export never grants an imported job permission to run. The active SQLite database and its sidecar files stay outside linked folders. |

Use tables for runs, attempts and steps, with stable IDs, attempt identity, explicit statuses and indexes for unfinished work and recent history. Keep transactional state updates small. Bind parameters, validate payloads at the boundary, and use a schema version and migrations. Probe which SQLite binary Expo SDK 58 actually ships on each installed platform. Use a serialized native writer with verified connection settings. Start with SQLite rollback journaling. Add WAL only if a measured need justifies it, the bundled engine includes the WAL-reset fix, and crash tests pass. Expo’s exclusive transaction helper uses another connection, so test that settings such as foreign-key enforcement apply on the connection executing the transaction. [Expo SDK 58 SQLite](https://docs.expo.dev/versions/v58.0.0/sdk/sqlite/) · [SQLite WAL and version notes](https://sqlite.org/wal.html)

**Cross-store edit protocol.** First commit a SQLite step stating the intended operation, command digest, target revision and fixed operation ID. The workspace writer then checks for a matching receipt while holding its lock. If absent, validate the current task and commit the edit and receipt together. If present, return the existing outcome without stamping new events. Finally mark the SQLite step applied with that receipt ID. A crash between the file commit and the SQLite update is repaired by reading the workspace receipt. A mismatched digest or changed task produces a conflict. Missing or damaged workspace state prevents the step from proceeding. Never let a SQLite success flag establish that a JSONL receipt or task edit exists. Compare receipts before replay, including edits later undone by the user.

**External execution protocol.** Record the dispatch intent before calling a provider. If Yatma can’t tell whether a request went through, reopen as **Delivery unknown** and let the user inspect the provider. Persist accepted job handles where supported and only mark completion on a verified outcome. An explicitly approved resend creates a new attempt. An interrupted foreground attempt can reopen in read-only mode to continue the discussion. A local task edit still requires the existing authorization and revision checks.

### Run invariants

- **One current attempt.** Resume compares the persisted attempt number and advances it in one SQLite statement. Only one caller can win. An old attempt cannot stage a new edit, interrupt the current attempt, or complete it. A repeated start leaves an existing run unchanged.
- **One unresolved edit at a time.** A run cannot stage another edit or complete while an outstanding edit lacks a receipt. This keeps uncertain outcomes visible. The resolver may copy a verified workspace receipt from an earlier attempt. It has no write capability against the task.
- **Completion is terminal.** A completed run cannot resume. Interrupted runs require an explicit resume. Opening the database never starts provider work. A version-one database migrates outstanding running rows to interrupted so a pre-migration runner cannot be treated as current.
- **Side effects cross a guarded boundary.** The [attempt effects adapter](../../apps/mobile/src/application/agentAttemptEffects.ts) checks the current attempt while holding a SQLite write transaction. The dispatch callback starts the request synchronously and returns its response promise without holding the lock over the network. Callers must persist the dispatch intent beforehand and treat a failure after dispatch starts as delivery unknown. A late reply still needs a fresh attempt check before it can change state. For edits, take the SQLite lock before the workspace lock, then run the existing revision check and file transaction under that fence. Recheck the authoritative receipt on retry. If the file commit succeeds before SQLite records its receipt, recover from the file receipt. An interrupted edit with no receipt stays pending until its outcome is known.

## Retention and portability

Measure row counts, cold startup, file growth and free space during the native spike. Retain unfinished work and the minimum history needed to resolve delayed or duplicate operations. Prune eligible terminal diagnostics only after the retention window or a verified export, using bounded delete transactions. Preserve workspace edit receipts and Undo history. SQLite handles reclaiming pages for reuse. Compact the on-disk file with a measured maintenance operation if necessary, allowing for free-space and lock requirements. WAL checkpoints, if enabled, bound the SQLite sidecar rather than deleting old conversation history. [SQLite VACUUM](https://sqlite.org/lang_vacuum.html)

Export a consistent snapshot to JSONL with the version, stable IDs, ordering and restore scope. Verify bytes before announcing success. Imported runs open as history or needing reconnection. The restore flow must verify matching workspace receipts before allowing continuation. Never resume imported or remote dispatches automatically. Keep prompt summarization separate so it can evolve without rewriting the execution record.

## Facades

| Boundary | Contract and implementation |
| --- | --- |
| Conversation UI → local never-rest facade | Extend the existing conversation contract if existing statuses and fields need new durable run capabilities. Keep unary start, recovery and stop as typed results. Persist intent before returning a start receipt. Host streams and audio keep their own lifecycle. |
| Agent runner → SQLite adapter | Proposed native storage under `apps/mobile/src/db`, consumed by the local application runner. Transactions read or update one run and its steps. Validate schema, workspace identity, active attempt and allowed transition. Return typed storage and recovery errors through the facade. |
| Agent runner → workspace writer | Reuse the workspace contract and serialized writer. Extend the existing applied receipt lookup only as needed to resolve the same operation ID and digest atomically. SQLite never writes task Markdown directly. |
| User export/import → JSONL | File boundary carries portable records with shared Effect schemas. Keep export/import adapters separate from SQLite and provider clients. Account wipe removes the run database, its sidecars and private exports after pending local runners are fenced. User-owned exports remain under user control. |

Keep contracts runtime-free with `as const satisfies ContractDef`. Adapt Effect schemas through Standard Schema and use neverthrow Results at the local boundary. Keep SQL and Expo imports in the mobile adapter. Reuse the existing contract tests and error conventions. [Yatma never-rest guide](../development/never-rest.md)

## Delivery tasks

- [ ] **SQ1 · Prove the native SQLite path.** No prerequisites. On installed iOS and Android builds record the actual SQLite version and journaling settings. Prove transaction boundaries, exclusive access, account fencing, full disk and abrupt termination with synthetic data. Compare cold reads and storage growth against the file journal. Use the existing JSONL path on web.
- [ ] **SQ2 · Build run storage and local facade wiring.** Depends on SQ1. Add versioned migrations, indexed active-run recovery, bounded retention fixtures and wipe behavior. Verify allowed transitions, repeated start, late completion, account switch and unopened or damaged database errors. Existing JSONL sessions remain readable.
- [ ] **SQ3 · Integrate edit reconciliation.** Depends on SQ2. Verify the same operation identity and digest against durable workspace receipts. Inject termination before the file commit, after it and before the SQLite outcome update. Prove that task history, Undo and the resumed job agree and the edit appears once.
- [ ] **SQ4 · Run and resume a real foreground job.** Depends on SQ3. Wire Conversation through the facade for the opt-in route. Relaunch offline, recover the exact step, then continue when connected. Exercise Stop, policy rejection and restart without a duplicate billable request. Run mobile and contracts typechecks, focused tests and installed-device acceptance before rollout.
- [ ] **SQ5 · Export portable history and validate maintenance.** Depends on SQ2 and SQ3. Verify consistent JSONL export, history-only import, account wipe and prune/reclaim behavior over a large fixture. Leave existing JSONL history intact. If previously started jobs remain when rollout is disabled, keep their status viewable and suppress new dispatch until the adapter is re-enabled.
- [ ] **SQ6 · Attach a hosted provider.** Depends on SQ4 and the native gate in the Grok Bot plan. Send once from Yatma, close the app, find the outcome in Grok Bot and return to the matching handoff. Validate late acknowledgement and missing result. Test automated result return separately.

## Risks and decisions

| Risk | Likelihood | Impact | Mitigation and task | Remaining concern |
| --- | --- | --- | --- | --- |
| Crash between SQLite and file commits causes repeat edits | Medium with two stores | High | SQ3 uses atomic workspace receipts and tests both crash directions | Corrupt receipts require repair |
| Native transaction settings or bundled engine behave differently | Medium until tested | High | SQ1 verifies versions, connection settings and crash recovery | Web retains JSONL |
| Provider gets a command before the phone loses the response | Medium | Medium | SQ4 and SQ6 persist delivery unknown and avoid automatic retry | User may deliberately resend |
| Retention deletes recoverable work or export opens old jobs as active | Medium | High | SQ2 and SQ5 retain unresolved state and import history with dispatch disabled | Choose window from actual usage |
| A new app or an older build interprets existing history differently | Medium during rollout | High | SQ2, SQ4 and SQ5 leave JSONL intact and gate new runs | Live cross-format migration is deferred |

No product decision blocks the native spike. Decide retention defaults and any active-job JSONL import after the recovery evidence. Extension to web, shared folders and provider-run scheduling remains outside the first slice.

## Implementation evidence

- **SQ1–SQ3 partial.** The [reference case](../../apps/mobile/src/db/agentRunStore.test.ts) runs the same SQL store as the [Expo adapter](../../apps/mobile/src/db/openAgentRunStore.native.ts), using Node 24's built-in SQLite 3.54.1. It commits a real workspace journal transaction in a temporary folder, kills a separate SQLite process before its outcome transaction commits, and recovers twice from the same on-disk receipt. A separate case caps SQLite page allocation and checks that a failed insert leaves the prior step intact. The fixture uses filesystem-backed storage and the real workspace transaction writer, with Expo filesystem and crypto substituted by Node equivalents.
- **Native release gate open.** An iOS simulator is available. No Android device is connected. Expo SDK 58's installed binary versions and failure behavior still need device verification. The native adapter is deliberately outside the normal Conversation path until that gate passes. SQ4–SQ6 remain pending.
- **Attempt boundary exercised on desktop.** The reference tests verify that a stopped attempt cannot start a new request or edit, a competing SQLite connection cannot interrupt a guarded workspace commit, and a network response can arrive after Stop without completing the old attempt. Replaying an edit with a matching workspace receipt bypasses the mutation callback. The guarded adapter is ready for the native runner spike. Existing Conversation still uses its JSONL path.

## Sources

Consulted 2026-12-15. [Expo SQLite SDK 58](https://docs.expo.dev/versions/v58.0.0/sdk/sqlite/) documents native APIs and transaction scope. [SQLite WAL](https://sqlite.org/wal.html) and [VACUUM](https://sqlite.org/lang_vacuum.html) inform engine selection and space recovery. [JSON Lines](https://jsonlines.org/) defines the portable record format.
