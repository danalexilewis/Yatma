---
type: plan
id: plans-feature-audit
title: "Yatma feature audit plan"
status: evidence
summary: "Scoring rubric and method used to produce the feature evidence index."
tags:
  - yatma
  - features
  - testing
---

# Yatma feature audit plan

2026-12-15 · Initial audit completed · See the [scored index](../feature-index.md) and [execution ledger](feature-improvements.md#execution-ledger)

## Outcome and scope

Publish one searchable Markdown index at proposed path
`docs/feature-index.md`. A reader should be able to find any Yatma capability,
see what works on each intended surface, follow the evidence, and identify the
next missing check. Show implementation separately from a 100-point readiness
score so a working feature with little evidence stays distinguishable from an
unfinished one. The first delivery inventories and scores existing work.
Adding tests, changing product behavior, deploying, and building a dashboard
are separate work.

## Where to look

Reconcile both directions. Start with promises and find code, then start with
reachable behavior and find promises. Use these sources as a discovery checklist.

| Source | What to account for |
| --- | --- |
| [Product](../product.md), [specs](../specs/), [plans](./), [development notes](../development/) | User outcomes, scenarios, follow-ons and superseded decisions. Start with [private alpha](private-alpha.md) and [next build](next-build.md). |
| [Mobile](../../apps/mobile/) | Trace routes, actions and platform variants through auth, capture, dictation, chat, triage, tasks, projects, routines, pages, Today, Now, player and settings. Include secondary actions and offline paths. |
| [Interfaces](../internals/interfaces.md), [contracts](../../packages/contracts/src/), [Worker](../../apps/worker/src/), [core](../../packages/core/src/) | Cross-check model settings, Gmail, review, images, sync, turns, tools, scheduling, storage and background behavior. Trace contracts to callers and mounted handlers. Include independent operational capabilities such as health separately. |
| [Test discovery](../../vite.config.ts), [scripts](../../package.json), [CI](../../.github/workflows/ci.yml), [proofs](../../apps/worker/src/proofs/) | Inspect assertions, fixtures, mocks, skipped cases and run records. Search beyond discovered test files for journeys and external acceptance records. |

The interface register mixes targets and implementation. The root test glob
includes multiple packages and says nothing about test depth. No obvious
dedicated E2E suite surfaced by filename in initial inspection. Verify that
during the audit. For example, [copy actions](../../apps/mobile/src/features/chat/deliverableActions.test.ts)
assert exact text through an injected writer. This supports focused coverage.
The [draft scenarios](../specs/chat-deliverables.spec.md) and that assertion
alone cannot establish a successful native clipboard round trip.

## Index contract

Maintainers write the index for product and engineering readers. Use a summary
table linking to stable detail headings. Record audit date, commit, working-tree
scope, run environment and rubric version once. Prefer a clean committed snapshot
for reproducibility. At planning time local edits affect chat, player, Today and
reduced motion. Keep them separate from committed evidence.

- Give each independently valuable outcome a permanent ID such as `CHAT-001`.
  Split copying text from sharing a file. Group variants under the same ID with
  separate scored rows when platforms differ. Count unique IDs and surface rows
  separately. Never reuse retired IDs. Link aliases to the canonical entry.
- Summary columns are ID, area, outcome, surface, implementation, focused tests,
  E2E, docs, total, verification state and next gap. Each detail lists required
  outcomes, linked implementation paths, named assertions and their boundaries,
  documentation anchors, score rationale and the smallest next action.
- For each test layer record coverage (none found, partial, full or unknown)
  separately from execution (passed, failed, skipped, blocked or unrun).
  Attach revision, date, environment and command or run link for results.
  Record manual acceptance separately. Unknowns need a search scope and reason.
- Include active targets even if unbuilt. Keep speculative ideas, retired work,
  tooling, duplicate aliases and isolated spikes in a disposition list with
  reasons and links. Map each reviewed source item to IDs or a disposition.
  Record unresolved scope conflicts explicitly and flag affected rows provisional.
  Update affected entries when behavior, tests or docs change. Preserve stable
  IDs and mark outdated run evidence historical.

## Proposed scoring v1

These weights are a planning judgment. Add one value per column per surface.
Use the highest fully supported tier. Missing or unknown evidence earns zero
in its column. Flag unknown scores as provisional. Never rescale the denominator.

| Dimension | Points and evidence |
| --- | --- |
| Implementation | 0 target only or unreachable · 15 working fragment · 30 reachable main path with required gaps · 50 all required paths wired, including applicable persistence and recovery |
| Focused automated tests | 0 none · 5 meaningful assertion on part of the outcome · 10 main path passes · 15 main path and applicable failure or edge cases pass |
| Automated E2E | 0 none · 5 runnable journey exists without a current pass · 15 main journey passes · 25 all required journeys pass on this surface |
| Documentation | 0 absent, misleading or target only · 5 accurate current usage or behavior · 10 also covers limitations and how to verify |

For both test layers cap existing meaningful coverage without a current pass
at 5. Permanently disabled placeholders earn zero. A current pass matches the
audited revision and surface. Flag any failing required path as blocked from
verified status and reassess implementation if it reveals a product defect.
Reserve **verified complete** for 100 with no open required gates. Show pending
device, provider or deployment checks even at 100.

Count unit, component, contract and integration assertions as focused tests.
An E2E must drive the supported entry point through the real behavior under
review and assert the observable result. For sync, change data on one client
and observe it on another. For an independent API feature use its public
endpoint through the actual backing service. Record substitutions. A mock
replacing the behavior being claimed disqualifies that journey. Never credit
one assertion in both layers or infer native coverage from web. Spec lint,
bundles and manual demos do not earn automated coverage points.

Calibration example, hypothetical only. Fully wired with strong focused tests
and full docs but no E2E scores 50 + 15 + 0 + 10 = **75**. Removing docs
drops it to **65**. With no tests or docs it scores **50**. Conversely, a
feature with full E2E and docs but no focused tests tops out at **85**.

## Ordered delivery

- [x] T1 (none) Create the proposed index header and source checklist. Pin the revision, inspect discovery and CI, and list available run records and inaccessible environments. Verify each evidence source has a scope and revision or is marked unknown.
- [x] T2 (T1) Reconcile the discovery checklist into IDs, surfaces, acceptance criteria and dispositions. Check every spec scenario, product section, route/action group and contract or background capability has a mapping. Reverse-check every ID against a source. Report unmapped items before scoring.
- [x] T3 (T2) Calibrate on chat copy, file sharing and two-client sync. Trace code and assertions, record substituted dependencies and calculate tiers. Recalculate from links alone and resolve ambiguities in the rubric before applying it broadly.
- [x] T4 (T3) Populate remaining rows. Run `pnpm test` against the recorded snapshot where available, inspect individual results and use existing journey commands discovered in T1 where configured. Record blocked runs and historical evidence separately. Check each positive score against its linked evidence and each zero against the search log.
- [x] T5 (T4) Publish the index with a link from [README](../../README.md). Report counts by implementation tier, missing E2E, missing focused tests, neither test layer, missing docs, failures and unknowns. List blockers first, then gaps by ascending score within area. Verify unique IDs, valid links, arithmetic, count denominators and zero unexplained omissions. Recheck the calibration cases and run `git diff --check`.

## Risks and handoff

| Risk | Likelihood | Impact | Mitigation and task | Remaining concern |
| --- | --- | --- | --- | --- |
| Documentation misses shipped actions, skewing the inventory | High | High | Reverse-map code and record dispositions in T2 | Hidden flags may obscure reachability |
| Mocked or historical passes inflate confidence | High | High | Pin runs in T1 and inspect boundaries in T3–T4 | External runs may be unavailable |
| Variants duplicate counts or hide native gaps | Medium | Medium | Separate ID and surface totals in T2 and T5 | New platforms require re-audit |

No blocking decision. Assume repository-visible scope and use the proposed
weights for the first pass. A later link or arithmetic checker can consume the
same records if manual upkeep becomes costly. No new runtime interface or
facade is needed.

## Guidance consulted 2026-12-15

[GOV.UK on user stories](https://www.gov.uk/service-manual/agile-delivery/writing-user-stories)
informs outcome-sized records and acceptance evidence in T2.
[Playwright on user-visible behavior](https://playwright.dev/docs/best-practices)
informs the observable assertions in T3. Neither source prescribes the weights
or requires adopting a test runner.
