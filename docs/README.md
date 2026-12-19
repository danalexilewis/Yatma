---
type: index
id: docs
title: Yatma documentation
status: current
summary: Find architecture decisions, source entry points, task data contracts, and verification evidence by question.
tags:
  - yatma
  - navigation
---

# Yatma documentation

| If you need to… | Start here |
| --- | --- |
| Trace a read, write, model turn, or recovery path | [Architecture](internals/architecture.md) |
| Read or edit workspace tasks with another tool | [Task data](task-data.md) and [task file example](examples/repair-bike.md) |
| Find a contract, its host, or its client | [Interface register](internals/interfaces.md) and [never-rest guide](development/never-rest.md) |
| Understand the product workflow | [Product](product.md) |
| Find the implementation, tests, or release gates for a feature | [Feature index](feature-index.md) and [verification guide](development/feature-verification.md) |
| Show clicks and their verified results in a PR | [Annotated E2E storyboards](development/feature-verification.md#annotated-e2e-storyboards) |
| Deploy the user handbook | [Handbook steps](plans/testflight-2026-12-17.md#5--publish-the-handbook) and [handbook build guide](../apps/handbook/README.md) |
| Prepare the private iOS beta | [TestFlight checklist](plans/testflight-2026-12-17.md#saturday-19-december--execution-checklist) and [UX fixes and checks](plans/ios-ux-review.md#implementation-ledger) |
| Find active delivery scope and acceptance evidence | [Private-alpha plan](plans/private-alpha.md) |
| Speak a task change on the phone | [Local voice](plans/local-voice.md) |
| Trace a hosted job or task handoff | [Optional durable agents](plans/local-tasks-durable-agents.md) and [Grok Bot handoff](plans/grok-bot.md) |
| Trace the storage decisions | [Markdown cutover](plans/transactional-markdown.md), [local tasks and hosted jobs](plans/local-tasks-durable-agents.md), [SQLite run recovery](plans/sqlite-agent-runs.md), and [transcript compaction direction](internals/architecture.md#transcript-compaction-direction) |

Use `rg -n '^(type|status|summary|tags):' docs -g '*.md'` to scan
metadata, then read the relevant section and follow its code or evidence links.
[Repository conventions](../AGENTS.md) apply when changing the implementation.

## Frontmatter

Use YAML with `type` (document role), `id` (unique and stable across moves),
`title`, `status`, a one-sentence `summary`, and topic `tags`. Add
`updated` when maintaining a meaningful revision date and `sources` where
source attribution belongs in metadata. Preserve tool-owned frontmatter in
specs and examples. The task example uses the exact task schema so tools can
load it directly.

`current` marks the maintained entry point for a subject. `reference`
marks supporting material. `mixed` means the body records both delivered work
and open targets. `proposed` and spec `draft` describe desired behavior.
`evidence` points to observations and checks. `historical` describes an
earlier design. Check section-level status and linked evidence when deciding
whether a feature works in a specific runtime.
