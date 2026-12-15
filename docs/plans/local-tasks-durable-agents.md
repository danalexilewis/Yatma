---
type: plan
id: plans-local-tasks-durable-agents
title: "Local tasks, optional durable agents and Git history"
status: mixed
summary: "Records the local task cutover and proposed bounded hosted jobs and Git history."
tags:
  - yatma
  - storage
  - hosted-agents
---

# Local tasks, optional durable agents and Git history

Planned 2026-12-15 · Local cutover implemented · Durable hosts and Git pending

## Outcome and first release

A person can manage tasks offline, edit Markdown for multiple projects in a workspace folder and use
Yatma without a cloud account. Connecting an agent gives it a bounded job.
It never grants a standing replica of the workspace. A job can finish while
the app is closed. Changes reach the files when Yatma next opens, checks the
result against current data and commits it locally.

First ship the removal of task replication and a working Cloudflare agent
with this boundary. Evaluate the OpenAI hosted alternative early. Keep
provider setup optional and independent of file location. Local Git history
can ship independently. Exclude remote Git hosting, live collaboration, a
distributed lock, billing changes and migrating old databases. Do not delete
anything already hosted as a side effect of upgrading.

## Baseline before this cutover

- The [Markdown cutover](transactional-markdown.md) replaced Expo SQLite.
  [Native files](../../apps/mobile/src/db/files.ts) and
  [web OPFS](../../apps/mobile/src/db/files.web.ts) feed a
  [recoverable writer](../../apps/mobile/src/db/journal.ts). The phone
  [folder picker](../../apps/mobile/src/db/phoneFolder.ts) connects an empty
  folder for editable task copies. The [adapter](../../apps/mobile/src/db/taskFolder.ts)
  reads external changes and retains private copies. Other entity views and
  private state remain app-managed. This differs from importing an arbitrary
  pre-existing collection or opening the same workspace on another device.
- 608 repository tests, mobile typecheck and iOS/Android bundle exports passed
  after linking phone folders. Mocked provider tests cover selective copying,
  edits and wipe behavior. Earlier Chromium checks covered OPFS edits and two
  tabs. Actual device grants, provider interruption and shared drives are
  unverified. The Squawkbox [card picker](https://github.com/danalexilewis/voice-note-jukebox/blob/769bbf0504ff0a60d2f01142706dc6f4daeccd38/src/cardFiles.ts)
  is a useful UI reference. Its [onboarding plan](https://github.com/danalexilewis/voice-note-jukebox/blob/769bbf0504ff0a60d2f01142706dc6f4daeccd38/docs/plans/light-onboarding.md)
  distinguishes working storage from exports.
- **Legacy Cloudflare uploads used two paths.** [AuthProvider](../../apps/mobile/src/features/auth/AuthProvider.tsx)
  started the [sync engine](../../apps/mobile/src/sync/engine.ts). It pushes
  events and subscribes for returned changes. [Chat](../../apps/mobile/src/sync/chatClient.ts)
  independently attached pending events. [Worker turns](../../apps/worker/src/agent/turn.ts)
  load and update the server fold. The [supervisor](../../apps/worker/src/agent/supervisor.ts)
  persists frames and reads batch events. Disabling only sync would leave
  uploads through chat and break tool results.
- The [welcome screen](../../apps/mobile/src/features/auth/CloudWelcome.tsx)
  advertised cloud storage. The updated app shows the local folder model.
  Previous app and Worker builds require an upgrade to close legacy routes.

## Workspace folder and shared-drive warning

Each workspace must have a folder that holds all its projects and tasks.
On phones, the user chooses that folder. A single folder selection covers the
whole workspace, including tasks outside projects. A linked folder stores the
working project and task documents. Private history, sync receipts and
recovery metadata stay in app-managed storage.

Use the existing ID-based paths for the first release.

```text
Workspace/
  projects/
    p_00000001.md
    p_00000002.md
  tasks/
    t_00000001.md
    t_00000002.md
    t_00000003.md
```

Each task's `projectId` points to a project file or is null for an unassigned
task. A task keeps its file path when it moves projects. This layout preserves
the current task format and lets other tools resolve project membership
without relying on folder names.

Use separate settings for the required **Workspace folder**,
**History** (off or local Git) and **Agent** (none or a verified host). No
selection implicitly enables another. Show the active folder, last successful
refresh, provider name, any pending commit and the last failure. Keep local
editing usable when the agent is unavailable.

Display this before linking any folder and in folder settings. Shared-drive
detection is unreliable. Let the person proceed.

> **Use this folder with one writer at a time.** Shared drives are untested
> for collaboration. Two people or devices editing together can overwrite
> changes or create duplicate files. Anyone with folder access can read task
> notes and deleted tasks. Keep a separate backup.

A folder can be shared by its owner at their discretion. A local lock cannot
coordinate a second device. Detect changed bytes, missing files, conflicting
IDs and provider conflict copies. Preserve both versions and show the affected
path. Never interpret disappearance as a delete or silently switch to a stale
private copy. A Git commit can help inspect history but cannot make a shared
drive safe for concurrent edits.

## Agent boundary and data lifetime

**Recommended flow** — on the phone, turn the user's request into a bounded
context with relevant fields, opaque per-job references and a local revision
map. Show what leaves the phone before enabling a provider. Titles, notes,
user prompts and model replies can contain sensitive data. Default to no
attachments, credentials, full history, journal, sync metadata or unrestricted
file access. Fetch more context only on a scoped request while connected.
While offline, a job lacking context must wait or return a partial result.

The host may keep identity, opaque job IDs, status, expiry, usage and retry
information. Keep plaintext task content out of Cloudflare persistence,
including tool traces, frames, alarms, analytics, cached prompts, logs, object
storage and error reports. A model provider processing a request can retain
its own inputs and outputs. Disclose the tested policy for each host. Never
describe an agent-enabled turn as entirely local.

For Cloudflare, use a provider job handle where supported. Otherwise process
context in memory, encrypt any pending result for the originating device
before persistence, and expire it after acknowledgement or a bounded TTL.
Use a reviewed encryption library and key lifecycle. If computation is
interrupted and the input cannot be reconstructed, report “needs device”
and resume from local state. No hidden plaintext replay queue. An encrypted
mailbox still stores ciphertext. If the policy excludes even task-derived
ciphertext on Cloudflare, use handles only and mark providers requiring a
mailbox unavailable. Start with handles only until the policy is explicit.

The phone owns all writes. Rehydrate current files, compare affected fields
against the local baseline, validate proposed commands using core schemas,
then call the serialized writer. Reuse the user's existing authorization for
requested edits. Show conflicts or unsolicited changes for review. Store the
job receipt and applied batch ID in the same file transaction. A repeat
delivery returns that receipt. Acknowledge only after commit. The agent may
say “proposed” or “waiting for device” until the phone confirms application.
No remote host can edit the phone while it is closed.

### Host options

| Setup | What is supported | What must be proved |
| --- | --- | --- |
| Offline | Existing files, focus and local commands | Cold start and edit with no auth, network or task upload |
| Personal Cloudflare | Retain Worker auth, budgets and Durable Object coordination. [Lifecycle](https://developers.cloudflare.com/durable-objects/concepts/durable-object-lifecycle/) permits eviction. [Alarms](https://developers.cloudflare.com/durable-objects/api/alarms/) can retry. | Resume by handle without storing task rows. Force eviction, duplicate alarm, provider timeout and cancellation. |
| OpenAI hosted agent with GPT-6.3 Astra | [Agents API](https://developers.openai.com/api/docs/guides/agents-api/overview) has durable sessions and [supports Astra](https://developers.openai.com/api/docs/guides/agents-api/configuration). [Hosted sandbox files](https://developers.openai.com/api/docs/guides/agents-api/environments/openai-hosted) last only for the sandbox lifetime. | Test project access, supported client credentials or a minimal broker, disconnect/resume, retention, cost, deletion and typed tool output. Do not assume a ChatGPT subscription grants API access. |
| Grok Bot / xAI | Candidate only. The [Responses reference](https://docs.x.ai/developers/rest-api-reference/inference/responses) describes retained responses and marks the background parameter as unused for compatibility. | Find a documented programmable Bot interface or alternative job API. Demonstrate retrieval after disconnect, cancellation, scoped credentials and deletion. A model endpoint alone does not establish a durable agent. |

Recommendation based on the current code is to keep Cloudflare as one
coordinator and test Astra as the first managed alternative. Neither host
needs a task database. Prefer a direct managed session when secure client
auth and recovery are demonstrated. A foreground-only chat request would be
simpler but would lose work when the phone closes. Session history and
[optional agent memory](https://developers.openai.com/api/docs/guides/agents-api/sessions/memory-and-history)
can leak prior task details, so isolate sessions per account and disable
cross-session memory by default. A session's persistence does not establish
scheduled wake-ups. Test scheduling separately before advertising it.

## Interfaces to change

| Consumer → provider | Contract and failure behavior |
| --- | --- |
| Settings and chat → proposed mobile agent client | Capability discovery, start, observe after frame, retrieve, cancel and acknowledge. Use stable request IDs and scoped host/account/device identity. Reject stale sessions. No sync-engine requirement. |
| Client and hosts → [core DTOs](../../packages/core/src/rpc.ts) and [turn contract](../../packages/contracts/src/turn.ts) | Define a new version with bounded input, expiry, opaque refs, progress and proposed commands. Reject legacy event arrays and unsupported peers before sending data. Keep Effect in core, Standard Schema and never-rest at the JSON boundary, streams in host adapters. |
| Host → device executor | Proposed actions carry job and operation IDs plus expected revision tokens. Resolve references locally, check the original intent and use [planBatch](../../packages/core/src/batch.ts). Return applied, rejected, waiting or conflict. Cloud results never supply trusted event IDs or complete replacement files. |
| App lifecycle → proposed local history runner | Per-account dirty revision, last activity, immutable Markdown snapshot, parent commit and durable job ID. Store queue metadata privately. A job can read only its closed session. |
| Editor → [document adapter](../../apps/mobile/src/db/documents.ts) | Preserve v1 new-file imports and v2 edits. Resolve project membership by ID. Ignore Git internals and unrelated files. A conflict must retain the user's bytes and prevent unsafe publication. |

## Git mode

On explicit enable, initialize a local repository and make a baseline commit
from an allowlist of user Markdown. Include a README if managed by Yatma.
Keep Git objects, queue and staging outside synced folder enumeration. Never
commit private state, credentials, conversations, attachments or journal
staging. Explain that deleted tasks may remain in history. Avoid taking over
an existing repository. A self-contained in-app repository is the simpler
first release. Opening it with external Git tools requires a separate
interoperability check or export.

Persist edits immediately. Use last activity plus a configurable inactivity
threshold (proposed default 30 minutes). A short app switch resumes the same
session. Use [native AppState](https://reactnative.dev/docs/appstate) and
[web visibility](https://developer.mozilla.org/en-US/docs/Web/API/Document/visibilitychange_event)
as hints. On resume or launch, close an expired dirty session from the
previously accepted bytes before incorporating new external changes. Queue
exactly one snapshot per closed session. Run only while the app is open.
Do not hold the workspace lock during Git computation.

Load the last committed view immediately. Show a small “Saving session”
spinner with accessible status. Reading and chat remain available. Disable
Markdown edits and defer agent mutations during commit. On success show a
quiet completion notice, refresh and revalidate queued proposals. On failure
retain the snapshot, offer retry and allow continuing without Git after
preserving the failed job. A retry after a crash must recognize an already
advanced Git reference. No empty commits. Use deterministic summaries.

## Ordered implementation and acceptance

- [ ] **A1 — Inventory outbound data.** No prerequisites. Trace mobile sync,
  chat bootstrap, Worker tools, supervisor frames, review/Gmail intake, images,
  search, alarms and cleanup. Add distinctive test values in fields unrelated
  to a request. Capture HTTP, WebSocket and host storage in a disposable
  environment. Pass when tests expose both current upload paths and enumerate
  every task-bearing store with its replacement or explicit disablement.
- [ ] **A2 — Connect and recover a multi-project workspace folder.** No
  prerequisites. Extend the current task-only adapter to read, validate and
  write working project and task documents. Require folder selection in phone
  setup and show the shared-drive warning. Verify two projects and an
  unassigned task reopen from the same folder, a project rename preserves
  membership, and moving a task keeps its ID and path. Exercise
  grant, cancellation, restart, revoked access, missing file, provider conflict
  copy, disconnect and external edit on iOS and Android. Preserve the external
  folder on cleanup. Reject missing project references without rewriting files. Verify users can proceed after the warning and recover
  without overwriting either copy. Keep shared-drive collaboration unsupported.
- [ ] **A3 — Prove a durable provider.** Requires A1. Use synthetic tasks and
  the same job on Cloudflare and OpenAI. Evaluate Grok only with a documented
  interface. Record auth, retention, disconnect, expiry, restart, stop, duplicate
  delivery and deletion results. Require one working configuration with zero
  Cloudflare task payload persistence before enabling hosted turns. Document
  unsupported capabilities and any unavoidable broker.
- [ ] **A4 — Version the job contract.** Requires A1, A3. Update core schemas,
  contracts and client/host fixtures. Test oversize input, old clients, cross-user
  reads, repeated starts, late responses and missing device keys. Require
  explicit rejection of event batches and an observable terminal state.
- [ ] **A5 — Separate chat from replication.** Requires A4. Replace automatic
  sync startup and turn outbox uploads. Stop treating local-only events as
  pending remote pushes. Implement the mobile executor and atomic receipt
  through the existing writer. Verify offline task CRUD, Today, search, undo,
  local history and one replayed agent proposal with exactly one applied edit.
- [ ] **A6 — Remove Cloudflare task storage.** Requires A4. Replace Worker
  EventStore reads and tool writes with scoped context and proposals. Remove
  task sync routes, subscriptions, projections and task FTS writes from new
  deployments. Audit traces, review ingestion, model settings, image flows and
  deletion. Disable unsupported integrations with a visible explanation.
  Force restart mid-turn and inspect all stores for A1 markers. Verify no task
  content remains and no legacy client can resume uploading.
- [ ] **A7 — Connect host choices.** Requires A5, A6. Replace “Set up cloud
  storage” with optional “Connect an agent”. Wire Cloudflare and any verified
  alternative behind the same client. Test no provider, switch, sign-out,
  cancellation, reconnect, stale results and host outage. A user must be able
  to disconnect and keep every task. A failed host must never trigger fallback
  to another provider without the user's choice.
- [ ] **G1 — Prove local Git.** Requires A2. Exercise [isomorphic-git's filesystem
  boundary](https://isomorphic-git.org/docs/en/fs) or a native equivalent on
  actual hosts. Verify standard Git can inspect a fixture history, the initial
  tree contains only allowed files and account changes cannot cross repositories.
- [ ] **G2 — Queue and publish sessions.** Requires G1, A5. Implement the lifecycle
  and UI above. Test a fake clock around the threshold, abrupt termination,
  concurrent tabs, repeated startup, commit failure, overlapping chat and a
  deferred agent edit. Verify one commit per dirty session, no mixed sessions
  and no blocked reads.
- [ ] **A8 — Deliver and document.** Requires A2, A7 for the agent release.
  G2 gates only Git. Run `pnpm test`, `pnpm -r typecheck`,
  `pnpm check:boundaries`, `pnpm check:specs` and the affected Playwright
  flows. Record real phone and deployed provider evidence separately. Update
  README, task guide, private-alpha and interface register. Default to local
  only. On failure disable hosted work, leave pending proposals visible and
  keep the Markdown workspace usable. Never re-enable legacy uploading as a
  recovery mechanism.

## Risks and open decisions

| Risk | Likelihood | Impact | Mitigation | Remaining concern |
| --- | --- | --- | --- | --- |
| Existing chat or logs retain tasks after sync removal | High given two upload paths | High, privacy breach | A1, A4–A6 marker tests and version rejection | Third-party model retention |
| Device offline during a required tool call | High on phones | Medium, job waits | A3–A7 resumable jobs and explicit waiting state | Some jobs require an open device |
| Drive or Git retries overwrite newer edits | Medium with external editors | High, work lost | A2, G1–G2 snapshot isolation and conflict copies | External tools ignore local locks |
| Provider credentials exposed in a client bundle | Medium for direct APIs | High, unauthorized usage | A3, A7 scoped access or broker | Direct mode may need to remain unavailable |
| Git fills local storage or stalls writing | Medium with long history | High, blocked saves | G1–G2 quota probes, retry and preserved snapshot | User must eventually free space |

No decision blocks A1 or A2. Treat Cloudflare as metadata-only unless a
different retention policy is explicitly chosen. A3 determines whether the
first host needs a separate inference service and whether direct OpenAI
access is viable. The Git threshold and external repository export can wait.

Sources linked at each decision were consulted 2026-12-15. Repository paths
describe current behavior. Provider documentation establishes candidate
capabilities only. All future tasks above remain unverified.

## Implementation ledger

Parallel ownership for the first implementation wave. The coordinator owns
integration, shared contracts and release verification.

- A1 and A3 audit and host feasibility have no code prerequisites. Research
  owner supplies evidence and a blocker assessment. No source ownership.
- A2 document owner handles mobile documents.ts and documents.test.ts.
  Keep existing reconcile and render signatures. Use project v1 and task v2.
- A2 folder owner handles mobile taskFolder.ts, files.ts, phoneFolder.ts,
  taskFolder.test.ts and TaskFolderSettings.native.tsx. Keep exported names.
  Map linked projects and tasks to their corresponding relative paths.
- G1 standalone history probe owner handles spikes/local-git/ only. No app
  dependencies. Prove standard Git history and allowlisted Markdown on disk.

### Cutover evidence

| Item | State | Evidence and remaining work |
| --- | --- | --- |
| A1 | Audited in source | Auth startup and turn bootstrap were independent upload paths. Worker RPC also reached the journal, projections, FTS, turn inputs and frames, imported review records and image storage. Scheduled handlers could run with no inbound request. Capture and inspect a disposable deployed instance for acceptance. |
| A2 | Implemented | Phone setup requires a workspace folder with projects and tasks. Older flat folders can be disconnected and relinked. Unit tests cover external edits, task moves, missing references and preservation of user files. Real phone grants, revoked access and provider interruption are still unverified. |
| A3 | Blocked on provider proof | Only the current synchronous OpenRouter configuration was found. OpenAI Agents requires a project credential with Agents API access and a host or credential broker for disconnect and retention tests. xAI deferred completion retrieval is one-time and expires after 24 hours. The Batch API has a different latency contract. Neither has passed the acceptance scenarios here. |
| A4–A7 | Legacy traffic cut off in source | The app no longer starts replication or attaches the journal to a hosted turn. The Worker rejects legacy task and agent endpoints, and legacy background callbacks no longer process task data. Existing deployed Workers require their own update. Hosted chat and Worker-backed settings, review, images and transcription are unavailable in the app. A bounded job contract, proposal executor and provider setup depend on A3. |
| G1 | Verified on macOS | The [Git probe](../../spikes/local-git/README.md) checks standard Git history, allowlisted contents, isolated session snapshots, retry and account separation. The probe uses a desktop CLI and keeps snapshots in memory. |
| G2 | Pending | Phone and browser Git storage, a durable queue and UI integration are still required. |
| A8 | Partial verification | 613 unit tests, three focused Chromium flows, iOS and Android exports, typechecks, package boundaries and spec lint passed. Host deployment and device acceptance remain open. |

Further provider sources consulted for A3 include [OpenAI session management](https://developers.openai.com/api/docs/guides/agents-api/sessions/manage),
[xAI deferred completions](https://docs.grok.com/developers/advanced-api-usage/deferred-chat-completions)
and the [xAI Batch API](https://docs.grok.com/developers/advanced-api-usage/batch-api).
