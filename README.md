# Yatma

Yet Another Task Management App — iOS-first tasks by touch or chat, saved in a local Markdown workspace.

Start with the [Yatma Handbook](apps/handbook/README.md) for your first task, storage choices, optional AI and privacy.

Building a task tool? The [task data guide](docs/task-data.md) explains how to
share validation rules, replay a Yatma export and represent a task in Markdown
with YAML frontmatter.

## Monorepo layout

```
apps/handbook/   Fumadocs user manual and static search
apps/mobile/     Expo Router app (Clerk, Markdown workspaces, sync, chat)
apps/worker/     Cloudflare Worker + UserSpace Durable Object (alchemy)
packages/core/   Effect-only schemas, fold, rules, RPC, tools, buildContext
packages/contracts/ Shared never-rest JSON contracts and Effect schema adapters
docs/            product, delivery plan, interface register, agent workflow
```

## Develop

```bash
pnpm install
pnpm dev:web
```

Open the printed local URL in one browser tab or the T3 preview. `dev:web` avoids
opening an additional system-browser tab. Development uses HTTPS and WSS, including
Metro itself. The launcher creates ignored certificates in `.certs/` using OpenSSL.
Trust `.certs/dev-ca.pem` on each development browser/device before connecting;
the launcher does not install it into the OS trust store or disable verification.
The leaf certificate includes localhost and the machine's current IPv4 addresses.
After a LAN address change or certificate expiry, remove the leaf certificate/key
and restart development to issue new ones under the same local CA.
Leave Clerk unconfigured for local-only
development; tasks are stored locally without a Worker or cloud database.

```bash
pnpm test
pnpm -r typecheck
pnpm check:boundaries
pnpm check:specs
```

- Mobile/native: `pnpm dev`. For hosted sign-in, copy `apps/mobile/.env.example`
  to `apps/mobile/.env` and set the publisher’s Clerk publishable key.
  Native setup requires choosing a folder for projects and tasks.

## Agent hosting

Task storage uses local workspace folders. Hosted agents are paused during
the transition away from remote workspace replication. The
[agent plan](docs/plans/local-tasks-durable-agents.md) covers Cloudflare and
managed provider options.

The isolated [Automerge feasibility spike](spikes/automerge-cloudflare/README.md)
does not change production storage or install dependencies into the main workspace.
Its local workerd test exercises real HTTPS/WSS and SQLite-backed Durable Objects.
It is not deployed-cloud or native-device acceptance.

Requires Node `^24` and pnpm `11.10.0`. Effect is pinned at `4.0.1`; alchemy at `2.0.0-beta.80`;
never-rest at `0.7.0` and neverthrow at `8.2.0`.

## Local storage

The app opens a fresh Markdown workspace for each account. Native workspaces
live under the Expo documents directory. Web uses the browser's origin-private
file system (OPFS). Web Locks serialize cooperating tabs and a BroadcastChannel
announces committed changes. Use HTTPS or localhost with a browser that supports
Web Locks and writable OPFS. Browser storage is private to that origin.

Tasks are editable Markdown with YAML frontmatter. The [task guide](docs/task-data.md)
covers file names, field rules and the standalone folder demo. The app keeps
history, preferences and sync state in a private JSON file alongside the
documents. Interrupted writes recover before the next read. Keep the whole
workspace private. Use JSONL export for history.

Previous local SQLite files are left untouched and are never imported.
The legacy Worker retains its stored data. New builds reject legacy task storage routes.

No Worker deployment, Clerk configuration, or cloud database is required for local
tasks and focus mode. Connected model requests require provider configuration.

Storage errors keep the workspace closed until its files recover successfully.

The [architecture map](docs/internals/architecture.md) covers current storage,
agent recovery, and the proposed SQLite transcript compaction path.

## Product

Start with the [documentation index](docs/README.md) or the [product guide](docs/product.md). Repository conventions are in [AGENTS.md](AGENTS.md).

The active [private-alpha delivery plan](docs/plans/private-alpha.md) records the
remaining integration work and acceptance gates. Read the
[interface register](docs/internals/interfaces.md),
[never-rest guide](docs/development/never-rest.md), and
[sub-agent setup](docs/development/sub-agents.md) before implementing a work item.

The [architecture map](docs/internals/architecture.md#runtime-and-ownership)
tracks the local runtime and links to the earlier Worker replication design.

The [next-build ledger](docs/plans/next-build.md#execution-ledger--2026-11-10)
records the local Chat/Today/player implementation, browser checks and remaining
device/backend gates. `pnpm profile:next-build` reports separate journal/fold and
bounded-presentation measurements. Original ambient loops are bundled locally;
`python3 scripts/generate-ambient-audio.py` regenerates them. Version 0.2.0 adds
the native notification module, so rebuild native development clients when updating.

Current local product direction: Conversation is the planning/query layer (`/list`
and task/project mentions); Today is the selected work stack. Focus is one surface:
desktop splits controls/queue and ambience, while mobile shows full-screen ambience
with bottom controls and the stack below. Assistant replies can attach copy-ready
text or a shareable `.md`/`.txt` file. See the
[refinement ledger](docs/plans/next-build.md#product-refinements--2026-11-11)
for implemented behavior, checks, and pending external acceptance.

## Feature coverage

Use the [feature index](docs/feature-index.md) to find implementation, focused tests, browser journeys and unresolved release gates for an outcome. Update the affected rows and evidence when changing features. The [verification guide](docs/development/feature-verification.md) explains how to run the local checks, interpret substitutions and record device and service results.
