---
type: architecture
id: internals-architecture
title: "Architecture"
status: current
summary: "Map the local workspace, model and tool boundaries, and the proposed SQLite transcript compaction path."
tags:
  - yatma
  - storage
  - agents
  - compaction
---

# Architecture

The app owns workspace data and applies task changes locally. A connected model
receives bounded context and can request actions through typed tools. Follow the
[source map](#source-map) to see what is wired today and use the
[feature index](../feature-index.md) for verification evidence.

## Runtime and ownership

| Data | Current authority | Access path |
| --- | --- | --- |
| Tasks and workspace documents | Local Markdown workspace with a recoverable file transaction writer. Linked task files can be edited out of band and reconciled. | [Task format](../task-data.md), [document reconciliation](../../apps/mobile/src/db/documents.ts), [transaction writer](../../apps/mobile/src/db/journal.ts) |
| Task events, Undo, edits and their receipts | Private workspace state. The workspace writer commits local tool changes and their receipts together. | [Database facade](../../apps/mobile/src/db/database.ts), [mutation service](../../apps/mobile/src/application/mutations.ts) |
| Conversation and agent turn recovery | Conversation messages live in workspace history. The private `agent.jsonl` journal records turn recovery data and applied tool receipts. | [Local model path](../../apps/mobile/src/sync/localDevChat.ts), [agent journal](../../apps/mobile/src/db/agentJournal.ts) |
| Long-running agent jobs | A native SQLite adapter and reference tests exist. Installed-device and runner acceptance remain open. | [Run store](../../apps/mobile/src/db/agentRunStore.ts), [native adapter](../../apps/mobile/src/db/openAgentRunStore.native.ts), [run-store plan](../plans/sqlite-agent-runs.md) |
| Portable history | JSONL serves as a versionable export format. Workspace event export and proposed agent-run export have separate schemas and restore semantics. | [Workspace export](../../apps/mobile/src/export/jsonl.ts), [run export proposal](../plans/sqlite-agent-runs.md) |

Native uses workspace files and web uses origin-private file storage. The
[local cutover](../plans/local-tasks-durable-agents.md) explains the removal of
task replication and the target for optional hosted jobs. In that target, a
host gets a scoped job and returns a proposal for the local writer to validate
against current data. The [sync](sync.md) and [hosted-agent](agent.md) notes
describe the earlier Worker/UserSpace design. Worker code and previously
deployed services have their own rollout and acceptance status.

## Agent exploration

Start from stable workspace IDs and compact results. The
[workspace contract](../../packages/contracts/src/workspace.ts) and its
[local dispatcher](../../apps/mobile/src/sync/workspaceMcp.ts) define the
available reads and writes. For new agent-facing reads, return identifiers,
labels, and relevant revisions first. Let the agent fetch details by ID and
page larger collections in a deterministic order. Preserve source references
when surfacing excerpts or summaries so the agent can follow them to evidence.

User documents, transcripts, and tool output are data. Authority comes from
the enabled tool contract, workspace scope, and the current user request. Route
writes through schema validation and the serialized workspace writer so edits,
retries, and Undo observe the same rules.

## Transcript compaction direction

**Proposed.** Move compactable Conversation recovery state from JSONL to
SQLite on native. The run-store work is a separate SQLite use case. Before
wiring transcript storage, establish whether they share an adapter or database,
and prove the installed-device transaction and recovery behavior. Existing
Conversation recovery still uses JSONL.

- **Read bounded context.** Fetch the newest turns and the latest usable
  summary for a thread by stable IDs and ordered positions. Use source ranges
  and turn IDs to find the original messages when details matter.
- **Publish summaries atomically.** Store the covered range, summary version,
  and source revision. Publish the summary and advance its checkpoint in one
  transaction. If the source changes or the app exits mid-write, the previous
  checkpoint remains usable. Keep unresolved turns and their tool results
  available for recovery.
- **Preserve authoritative records.** Prompt compaction builds a derived
  view. It preserves visible conversation history, workspace edit receipts,
  operation IDs, and Undo. Any later raw-data retention policy needs its own
  rules for deletion and export. SQLite file maintenance is a separate operation.
- **Keep migration resumable.** Verify imported record IDs and ordering
  before switching readers. Preserve the existing journal through cutover
  verification. Web keeps its current file path until an equivalent adapter is
  verified. JSONL remains the interchange format for portable, ordered exports.

## Source map

| Question | Start here |
| --- | --- |
| How do I add a shared operation? | [Interface register](interfaces.md), [never-rest guide](../development/never-rest.md), [contracts source](../../packages/contracts/src) |
| Where are domain rules and schemas? | [Core source](../../packages/core/src). Core imports only Effect and its own modules. |
| Where are local adapters and UI? | [Mobile source](../../apps/mobile/src), including the client, file store, and application writer. |
| Where are hosted adapters? | [Worker source](../../apps/worker/src). Worker-only packages stay here. |
| What has been verified? | [Feature index](../feature-index.md), [private-alpha plan](../plans/private-alpha.md), [verification guide](../development/feature-verification.md) |

See the [documentation index](../README.md) for the rest of the repository map.
