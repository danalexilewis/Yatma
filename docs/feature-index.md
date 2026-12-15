---
type: index
id: feature-index
title: "Yatma feature index"
status: evidence
summary: "Find each feature's entry points, focused tests, browser journeys, and outstanding release gates."
tags:
  - yatma
  - features
  - testing
---

# Yatma feature index

Audited 2026-12-15 against the [working snapshot](#run-records). The original inventory had 24 IDs, one more than its reported count. Every original ID still resolves below. This revision separates outcomes and surface evidence. **No outcome is verified complete.** Start with the [open gates](#release-gates), then use the ID links to inspect source and tests.

## Summary

**23 of 72 rows have a passing end-to-end journey.** All 23 passes are on web. Four rows have automation awaiting an environment. The other 45 have no qualifying journey. Every row has some focused coverage, but six cover only part of the behavior. Documentation exists for every row, with 25 still missing a limitation or a reproducible check. Scores remain provisional until the required release gates pass.


| IDs | Rows | I0 | I15 | I30 | I50 | No E2E | No focused | Neither | No docs | Unknown | Failed | Blocked | E2E passed |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 50 | 72 | 0 | 0 | 49 | 23 | 45 | 0 | 0 | 0 | 0 | 0 | 43 | 23 |

All counts except IDs use scored rows. [Rubric v1](plans/feature-audit.md#proposed-scoring-v1) adds implementation (I), focused (F), end-to-end (E) and documentation (D) out of 100. I30 has a reachable path with gaps. I50 has the required wiring including recovery. F5 covers part, F10 a main path and F15 a main path plus an edge. E5 is runnable without a pass, E15 a passing main journey and E25 all required journeys. D5 describes usage and D10 adds limits and checks. Zero means no qualifying evidence found. A blocked gate can coexist with passing focused assertions.

Shared covers a common client path where neither web nor native has qualifying journey evidence. Native groups iOS and Android only while both remain unrun. Connected includes the app and actual service. Split these rows as results diverge. A dash means no qualifying journey was found. Named focused assertions below all use F1. See [verification instructions](development/feature-verification.md) and [task IDs](plans/feature-improvements.md).

## Outcomes

| ID | Outcome | Surface | I | F | E | D | Total | State | Journey | Next check |
|---|---|---|---:|---:|---:|---:|---:|---|---|---|
| [AUTH-001](#auth-001) | Sign in, isolate and sign out | Connected | 30 | 10 | 0 | 10 | 50 | Blocked | — | T13 switch Clerk users with a stale request |
| [AUTH-002](#auth-002) | Confirm and retry permanent deletion | Connected | 30 | 15 | 0 | 10 | 55 | Blocked | — | T18 interrupt cleanup and verify both accounts |
| [CHAT-007](#chat-007) | Dictate and send a command | Connected | 30 | 10 | 0 | 5 | 45 | Blocked | — | T16 verify live transcript, denial and retry |
| [CHAT-002](#chat-002) | Search messages and tasks | Native | 30 | 15 | 0 | 5 | 50 | Blocked | — | T08 repeat on device · return to a match outside the loaded window |
| [CHAT-005](#chat-005) | Insert task and project references | Native | 30 | 15 | 0 | 5 | 50 | Blocked | — | T08 repeat on device · reopen a renamed project by ID |
| [CHAT-006](#chat-006) | Recover and stop model turns | Connected | 30 | 15 | 0 | 5 | 50 | Blocked | — | T15 detach and stop separate metered turns |
| [CHAT-010](#chat-010) | Plan a day with the model | Connected | 30 | 15 | 0 | 5 | 50 | Blocked | — | T15 check explicit selection and time zone |
| [CHAT-001](#chat-001) | Live task copies and list membership | Native | 30 | 15 | 5 | 5 | 55 | Blocked | M0 | T11 run on both OSes · check long history and remounted copies |
| [CHAT-009](#chat-009) | Generate or revise takeaway cards | Connected | 30 | 15 | 0 | 10 | 55 | Blocked | — | T15 verify revision history and image refusal |
| [CHAT-003](#chat-003) | Copy a reply snapshot | Shared | 50 | 15 | 0 | 10 | 75 | Blocked | — | T09 paste an actual stored reply in a second field |
| [CHAT-004](#chat-004) | Read and deliver a text file | Native | 50 | 15 | 0 | 10 | 75 | Blocked | — | T09 repeat on device · compare a stored revision and the received file |
| [CHAT-004](#chat-004) | Read and deliver a text file | Web | 50 | 15 | 0 | 10 | 75 | Blocked | — | T09 compare a stored revision and the received file |
| [GMAIL-001](#gmail-001) | Connect, import and revoke Gmail | Connected | 30 | 15 | 0 | 10 | 55 | Blocked | — | T17 use paged imports and replay a callback |
| [NAV-001](#nav-001) | Workspace navigation and quick switch | Native | 30 | 5 | 0 | 5 | 40 | Blocked | — | T04 repeat on device · check focus return after a cold deep link |
| [PAGE-001](#page-001) | Read, edit, pin, restore and discuss pages | Shared | 50 | 15 | 0 | 10 | 75 | Blocked | — | T07 use an existing curated page after restart |
| [PLAYER-004](#player-004) | Manage allowance reminders | Native | 30 | 10 | 0 | 10 | 50 | Blocked | — | T12 repeat on device · check actual OS delivery and cancellation |
| [PLAYER-001](#player-001) | Track and adjust work intervals | Native | 30 | 15 | 0 | 10 | 55 | Blocked | — | T12 repeat on device · compare elapsed time through interruption |
| [PLAYER-002](#player-002) | Load and reuse routine templates | Native | 50 | 15 | 0 | 10 | 75 | Blocked | — | T12 repeat on device · compare historical days after editing a routine |
| [PROJECT-002](#project-002) | Wrap up and curate knowledge | Connected | 30 | 5 | 0 | 5 | 40 | Blocked | — | T15 verify generated content and wrap-up undo |
| [PROJECT-001](#project-001) | Create, scope and archive projects | Native | 30 | 10 | 0 | 10 | 50 | Blocked | — | T07 repeat on device · verify target dates, bookmarks and unarchive |
| [REVIEW-002](#review-002) | Schedule a daily invitation | Connected | 30 | 15 | 0 | 10 | 55 | Blocked | — | T17 restart with clients closed across a missed date |
| [SETTINGS-001](#settings-001) | Manage an account model key | Connected | 30 | 15 | 0 | 10 | 55 | Blocked | — | T15 use a replaced key in a real turn |
| [SETTINGS-003](#settings-003) | Author and remove saved skills | Native | 30 | 15 | 0 | 10 | 55 | Blocked | — | T15 repeat on device · invoke and undo a saved skill |
| [SETTINGS-006](#settings-006) | Refresh usage and token allowance | Connected | 30 | 15 | 0 | 10 | 55 | Blocked | — | T18 compare refreshed totals with a capped turn |
| [SETTINGS-007](#settings-007) | Ping the sync server | Connected | 30 | 15 | 0 | 10 | 55 | Blocked | — | T18 check a successful ping and recovery |
| [SETTINGS-008](#settings-008) | Persist automatic dictation sending | Native | 50 | 15 | 0 | 5 | 70 | Blocked | — | T16 repeat on device · check a real transcript in both modes |
| [SETTINGS-004](#settings-004) | Persist theme and accent | Native | 50 | 15 | 0 | 10 | 75 | Blocked | — | T18 repeat on device · check system appearance and accent switching |
| [SETTINGS-005](#settings-005) | Export the local event journal | Native | 50 | 15 | 0 | 10 | 75 | Blocked | — | T18 repeat on device · inspect a signed-in export at its destination |
| [SYNC-001](#sync-001) | Replicate changes and recover outbox | Connected | 30 | 15 | 0 | 5 | 50 | Blocked | — | T14 converge two independent clients across restart |
| [SYNC-002](#sync-002) | Reject incompatible journal readers | Connected | 50 | 15 | 0 | 5 | 70 | Blocked | — | T14 exercise an older client against staging |
| [TASK-009](#task-009) | Delete and restore tasks | Native | 30 | 5 | 0 | 10 | 45 | Blocked | — | T04 repeat on device · restore from a historical task widget |
| [TASK-003](#task-003) | Edit description, checklist and priority | Native | 30 | 15 | 0 | 10 | 55 | Blocked | — | T06 repeat on device · reopen a legacy task without checklist fields |
| [TASK-004](#task-004) | Undo a batch and preserve later edits | Native | 30 | 15 | 0 | 10 | 55 | Blocked | — | T14 test a second writer on another device |
| [TASK-007](#task-007) | Upload and read private images | Connected | 30 | 15 | 0 | 10 | 55 | Blocked | — | T13 read from a second client and reject foreign reads |
| [TASK-001](#task-001) | Create and edit task details | Native | 30 | 15 | 5 | 10 | 60 | Blocked | M0 | T11 run on both OSes · verify a cold deep link and failed saves |
| [TASK-008](#task-008) | Schedule separately from deadlines | Native | 50 | 15 | 0 | 10 | 75 | Blocked | — | T06 repeat on device · clear a schedule at a day boundary |
| [TASK-002](#task-002) | Complete and reopen tasks | Native | 50 | 15 | 5 | 10 | 80 | Blocked | M0 | T11 run on both OSes · check completion during account change |
| [TODAY-001](#today-001) | Order, defer and remove commitments | Native | 30 | 15 | 0 | 10 | 55 | Blocked | — | T06 repeat on device · verify effort after removal and deferral |
| [TODAY-002](#today-002) | Add independent activities and breaks | Native | 30 | 15 | 0 | 10 | 55 | Blocked | — | T06 repeat on device · resize and suppress a generated break |
| [TRIAGE-001](#triage-001) | Place, close and revisit priority cards | Native | 30 | 15 | 0 | 5 | 50 | Blocked | — | T08 repeat on device · compare a superseded card after later edits |
| [TRIAGE-002](#triage-002) | Approve and disable methods | Native | 50 | 15 | 0 | 5 | 70 | Blocked | — | T08 repeat on device · disable every method and try a model request |
| [WORKER-001](#worker-001) | Serve health on both aliases | Worker | 50 | 15 | 5 | 10 | 80 | Blocked | S0 | T13 run HTTPS and anonymous WSS on staging |
| [CHAT-008](#chat-008) | Manual capture with a receipt | Shared | 30 | 15 | 0 | 5 | 50 | Partial | — | T04 restart offline after a manual capture |
| [CHAT-001](#chat-001) | Live task copies and list membership | Web | 30 | 15 | 15 | 5 | 65 | Partial | B1 | T04 check long history and remounted copies |
| [CHAT-002](#chat-002) | Search messages and tasks | Web | 30 | 15 | 15 | 5 | 65 | Partial | B1 | T08 return to a match outside the loaded window |
| [CHAT-005](#chat-005) | Insert task and project references | Web | 30 | 15 | 15 | 5 | 65 | Partial | B1 | T08 reopen a renamed project by ID |
| [LOCAL-001](#local-001) | Unsigned workspace and local tools | Web | 30 | 15 | 15 | 5 | 65 | Partial | B1 | T03 verify a live local proxy request |
| [NAV-001](#nav-001) | Workspace navigation and quick switch | Web | 30 | 5 | 15 | 5 | 55 | Partial | B1 | T04 check focus return after a cold deep link |
| [PLAYER-003](#player-003) | Change ambience independently | Shared | 30 | 15 | 0 | 5 | 50 | Partial | — | T12 listen through an interruption and user switch |
| [PLAYER-001](#player-001) | Track and adjust work intervals | Web | 30 | 15 | 15 | 10 | 70 | Partial | B1 | T12 compare elapsed time through interruption |
| [PLAYER-005](#player-005) | Report unavailable reminders | Web | 50 | 5 | 15 | 10 | 80 | Partial | B1 | T12 check the web adapter directly |
| [PLAYER-002](#player-002) | Load and reuse routine templates | Web | 50 | 15 | 15 | 10 | 90 | Partial | B1 | T12 compare historical days after editing a routine |
| [PROJECT-001](#project-001) | Create, scope and archive projects | Web | 30 | 10 | 15 | 10 | 65 | Partial | B1 | T07 verify target dates, bookmarks and unarchive |
| [REVIEW-001](#review-001) | Review and choose work offline | Shared | 30 | 15 | 0 | 10 | 55 | Partial | — | T17 select, dismiss and undo a real intake item |
| [SETTINGS-003](#settings-003) | Author and remove saved skills | Web | 30 | 15 | 15 | 10 | 70 | Partial | B1 | T15 invoke and undo a saved skill |
| [SETTINGS-008](#settings-008) | Persist automatic dictation sending | Web | 50 | 15 | 0 | 5 | 70 | Blocked | — | T16 check persistence with connected transcription |
| [SETTINGS-002](#settings-002) | Manage a local development key | Web | 50 | 15 | 15 | 10 | 90 | Partial | B1 | T15 confirm the new key reaches the provider |
| [SETTINGS-004](#settings-004) | Persist theme and accent | Web | 50 | 15 | 15 | 10 | 90 | Partial | B1 | T18 check system appearance and accent switching |
| [SETTINGS-005](#settings-005) | Export the local event journal | Web | 50 | 15 | 15 | 10 | 90 | Partial | B1 | T18 inspect a signed-in export at its destination |
| [TASK-005](#task-005) | Filter, sort and bulk assign tasks | Shared | 30 | 10 | 0 | 5 | 45 | Partial | — | T06 verify bulk assignment in a filtered view |
| [TASK-009](#task-009) | Delete and restore tasks | Web | 30 | 5 | 15 | 10 | 60 | Partial | B1 | T04 restore from a historical task widget |
| [TASK-001](#task-001) | Create and edit task details | Web | 30 | 15 | 15 | 10 | 70 | Partial | B1 | T04 verify a cold deep link and failed saves |
| [TASK-003](#task-003) | Edit description, checklist and priority | Web | 30 | 15 | 15 | 10 | 70 | Partial | B1 | T06 reopen a legacy task without checklist fields |
| [TASK-004](#task-004) | Undo a batch and preserve later edits | Web | 30 | 15 | 15 | 10 | 70 | Partial | B1 | T14 repeat with a second writer on another client |
| [TASK-006](#task-006) | Resolve task cover fallbacks | Shared | 50 | 15 | 0 | 10 | 75 | Partial | — | T06 reopen with an unreachable image |
| [TASK-002](#task-002) | Complete and reopen tasks | Web | 50 | 15 | 15 | 10 | 90 | Partial | B1 | T04 check completion during account change |
| [TASK-008](#task-008) | Schedule separately from deadlines | Web | 50 | 15 | 15 | 10 | 90 | Partial | B1 | T06 clear a schedule at a day boundary |
| [TODAY-003](#today-003) | Correct recorded work time | Shared | 30 | 15 | 0 | 5 | 50 | Partial | — | T12 compare corrected totals after restart |
| [TODAY-001](#today-001) | Order, defer and remove commitments | Web | 30 | 15 | 15 | 10 | 70 | Partial | B1 | T06 verify effort after removal and deferral |
| [TODAY-002](#today-002) | Add independent activities and breaks | Web | 30 | 15 | 15 | 10 | 70 | Partial | B1 | T06 resize and suppress a generated break |
| [TRIAGE-001](#triage-001) | Place, close and revisit priority cards | Web | 30 | 15 | 15 | 5 | 65 | Partial | B1 | T08 compare a superseded card after later edits |
| [TRIAGE-002](#triage-002) | Approve and disable methods | Web | 50 | 15 | 15 | 5 | 85 | Partial | B1 | T08 disable every method and try a model request |

## Release gates

The [private-alpha scenario](plans/private-alpha.md#integrated-acceptance-scenario) remains open on all ten steps. No hosted CI, device, provider, account deletion or deployment pass is claimed. The following gaps take priority over totals.

| Steps | Current boundary | Next action |
|---|---|---|
| 1–3 | Local profiles are isolated. No second authenticated client, deployed journal, Workers runtime FTS or cold offline build was available. | T11–T14 provision two disposable sessions and record offline restart, retry, convergence and account isolation. |
| 4–7 | After reload, one offline Undo reverted two scripted rounds, showed both reasons and preserved a later manual title. No live turn, background recovery or cross-client Undo ran. | T10, T14–T15 compare durable reasons and skipped fields on both clients after a later manual edit. |
| 8 | A new project starts empty. Editing and restoration use a component fixture. The local seed has no curated pages or generated attachments. | T07, T09, T15 use existing curated content and a metered test key to inspect wrap-up, files, usage and revisions. |
| 9 | Microphone and audio fixtures substitute hardware. No signed build, attached Android device or transcription binding was available. | T11, T12, T16 check physical iPhone and Android including interruptions, reduced motion, reminders, paste and share destinations. |
| 10 | Retry, storage rollback and pending deletion have fixture coverage. No isolated Clerk, Gmail, R2 or usage-cap environment was supplied. | T13, T17–T18 verify callback fencing, external cleanup, retained isolation and retry on disposable staging only. |

## Run records

The [16 December UX checks](plans/ios-ux-review.md#implementation-ledger) cover the local TestFlight configuration. The dictation row now requires a connected test environment. The disconnected settings journey verifies that unavailable actions are hidden.

2026-12-15, macOS 26.7.3, Node 24.24.0, pnpm 11.10.0. Base `11b9382e838b86c3f17861e4fb3ae8f723f62409`. BASE ran on a clean archive. F1 and B1 refer to a separate local source snapshot including concurrent thread, Today, Focus, reduced-motion and workspace changes. No pass transfers automatically to a later edit. Source SHA-256 `cf42bba0829e2076730fcac4972f024551f400a2796438c06bcc978de547d10f` covers sorted repository-relative paths, a NUL and the raw SHA-256 of each file in apps, packages, e2e and the root package, lockfile, workspace, Vite and Playwright configs. Ignored files are excluded. The results here are the retained local record. No screenshots containing private data were published.

| Run | Surface | State | Command | Observation |
|---|---|---|---|---|
| BASE | Shared | passed | `pnpm test` and repository checks | 520 tests across 99 files, four typechecks, boundaries and five specs on the base commit. |
| F1 | Shared | passed | `pnpm test` | 554 tests across 106 test files, no skips. All four package typechecks, Playwright TypeScript, package boundaries and five spec lints passed. Includes mocked native APIs, component harnesses, scripted turns and in-process SQLite and HTTP fixtures. |
| B1 | Web | passed | `pnpm test:web` | Chromium headless shell 1259, Playwright 1.66.0. Two independent runs from empty profiles, 33 cases each, no retries. See [journeys](../e2e/web/local.spec.ts). |
| M0 | Native | blocked | `maestro test e2e/native/task-journey.yaml` | No Maestro installation or candidate app on the booted iOS 26.5 simulator. No Android target attached. Both platforms need independent runs. |
| S0 | Worker | blocked | `node e2e/service/health.mjs` | Missing disposable HTTPS origin. Unset configuration exits 2 before network access. |

A temporary wrong expected title failed at the final reload check. Restoring the real expectation passed. Initial browser runs also exposed an unreachable triage redirect, missing checked states and invisible validation messages. The corrected journeys passed. A routine test now waits for the saved preference before reload. Timing and selector failures during development carry no pass credit. Hosted branch checks and production configuration remain outside these local runs.

Calibration examples are [copy](#chat-003), [file delivery](#chat-004) and [sync](#sync-001). Clipboard writers, Blob clicks, simulated sharing and journal fixtures earn focused evidence only. The browser downloads real JSONL bytes. It never exercises a generated file card. Simulated provider messages prove only local behavior. The browser goes offline after loading the application. There is no cold offline boot claim. A scene selection does not demonstrate audible playback. Offline empty review, disconnected diagnostics and missing-key guidance cover failure states without establishing their connected main paths.

## Coverage map

Start with [routes](../apps/mobile/app/_layout.tsx), [tabs](../apps/mobile/app/%28tabs%29/_layout.tsx), [Worker host](../apps/worker/src/worker.ts) and [account object](../apps/worker/src/UserSpace.ts). Each original ID remains a canonical heading. Splits retain the parent and add adjacent IDs for separate outcomes. Product principles apply across the index. Tooling, earlier plans, draft-only concepts, test spikes and [future project sharing](internals/interfaces.md#future-project-sharing-boundary) carry no score.

| Source or entry point | Disposition |
|---|---|
| Home, [Now](../apps/mobile/src/features/now/NowScreen.tsx), Conversation, capture and task sheet | CHAT-001 through CHAT-010 and TASK-001 through TASK-009. Chat tab, chat ID and per-project chats redirect home. |
| Tasks, Today, Routines, Focus and triage | TASK, TODAY and PLAYER rows. The legacy triage route redirects to Today. Use Conversation for TRIAGE-001 and Settings for TRIAGE-002. Reminders and shared microphone ownership are PLAYER-004, PLAYER-005 and CHAT-007. |
| More, desktop navigation and quick switch | NAV-001 links to existing destinations. The unlinked legacy triage screen has no separate user outcome. |
| Projects, project layout, overview, tasks, handbook, context and page ID | PROJECT-001, PROJECT-002, PAGE-001. Curation and wrap-up are separate from viewing a saved page. |
| Sign-in, Settings, Gmail callback and Needs review | AUTH, SETTINGS, LOCAL, GMAIL and REVIEW rows. Gmail import is manual. Only review invitations use the daily callback. |
| [Health](../packages/contracts/src/health.ts), [sync](../packages/contracts/src/sync.ts), [turn](../packages/contracts/src/turn.ts) | WORKER-001 for both aliases. SYNC-001 and SYNC-002 cover journal, acknowledgements, schema gates, projections and outbox. CHAT-006 covers start, observe, get and stop. Search indexing backs CHAT-002. |
| [Model settings](../packages/contracts/src/modelSettings.ts), [images](../packages/contracts/src/images.ts) | SETTINGS-001 for account key read, replace and remove. SETTINGS-006 for usage. TASK-007 covers storage settings and private image bytes. AUTH-002 includes cleanup. |
| [Review](../packages/contracts/src/review.ts), [Gmail](../packages/contracts/src/gmail.ts) | REVIEW-002 reads and saves the schedule. GMAIL-001 covers status, begin, complete, import and disconnect. REVIEW-001 owns decisions. |
| [RPC](../packages/core/src/rpc.ts), alarms, model tools and audio | Settings diagnostics, deletion, voice, turn recovery and wrap-up map to SETTINGS-007, AUTH-002, CHAT-007, CHAT-006 and PROJECT-002. Planning, skills, cards and methods map to CHAT-010, SETTINGS-003, CHAT-009 and TRIAGE-001. |

The [five specs](#scenario-ledger) map 43 widget, 29 stack, 17 conversation review, 9 prioritisation card and 5 deliverable scenarios. Outcomes outside those specs come from the product, routes and interfaces above. For focused coverage, the search included the [workspace test glob](../vite.config.ts), assertions, mocks and skipped cases. Browser coverage comes only from [Playwright](../playwright.config.ts). Unrelated setup or navigation through a screen earns no points for its other controls.


## Entry points

Each Expo route and contract module has a primary owner below. Layout and redirect rows point to the outcome they serve. Aliases retain compatibility without adding scores. The checker compares this list to both source directories.

| Source | Outcome IDs |
|---|---|
| [(auth)/sign-in.tsx](../apps/mobile/app/%28auth%29/sign-in.tsx) | AUTH-001 |
| [(tabs)/_layout.tsx](../apps/mobile/app/%28tabs%29/_layout.tsx) | NAV-001 |
| [(tabs)/chat.tsx](../apps/mobile/app/%28tabs%29/chat.tsx) | CHAT-001, CHAT-002, CHAT-003, CHAT-004, CHAT-005, CHAT-006, CHAT-007, CHAT-008, CHAT-009, CHAT-010, TASK-004, TRIAGE-001, REVIEW-001, REVIEW-002, GMAIL-001 |
| [(tabs)/contacts.tsx](../apps/mobile/app/%28tabs%29/contacts.tsx) | NAV-001, PROJECT-001 |
| [(tabs)/index.tsx](../apps/mobile/app/%28tabs%29/index.tsx) | NAV-001, TODAY-001 |
| [(tabs)/more.tsx](../apps/mobile/app/%28tabs%29/more.tsx) | NAV-001 |
| [(tabs)/projects.tsx](../apps/mobile/app/%28tabs%29/projects.tsx) | PROJECT-001 |
| [(tabs)/routines.tsx](../apps/mobile/app/%28tabs%29/routines.tsx) | PLAYER-002, PLAYER-004, PLAYER-005 |
| [(tabs)/settings.tsx](../apps/mobile/app/%28tabs%29/settings.tsx) | SETTINGS-001, SETTINGS-002, SETTINGS-003, SETTINGS-004, SETTINGS-005, SETTINGS-006, SETTINGS-007, SETTINGS-008, AUTH-001, AUTH-002, TRIAGE-002 |
| [(tabs)/tasks.tsx](../apps/mobile/app/%28tabs%29/tasks.tsx) | TASK-001, TASK-002, TASK-005, TASK-009 |
| [(tabs)/today.tsx](../apps/mobile/app/%28tabs%29/today.tsx) | TODAY-001, TODAY-002, TODAY-003 |
| [(tabs)/triage.tsx](../apps/mobile/app/%28tabs%29/triage.tsx) | TRIAGE-001, TODAY-001 |
| [_layout.tsx](../apps/mobile/app/_layout.tsx) | NAV-001, AUTH-001, LOCAL-001, SYNC-001 |
| [chat/:id.tsx](../apps/mobile/app/chat/%5Bid%5D.tsx) | CHAT-001 |
| [contact/:id.tsx](../apps/mobile/app/contact/%5Bid%5D.tsx) | PROJECT-001, GMAIL-001 |
| [focus.tsx](../apps/mobile/app/focus.tsx) | PLAYER-001, PLAYER-003 |
| [gmail-callback.tsx](../apps/mobile/app/gmail-callback.tsx) | GMAIL-001 |
| [page/:id.tsx](../apps/mobile/app/page/%5Bid%5D.tsx) | PAGE-001 |
| [project/:id/_layout.tsx](../apps/mobile/app/project/%5Bid%5D/_layout.tsx) | PROJECT-001 |
| [project/:id/chats.tsx](../apps/mobile/app/project/%5Bid%5D/chats.tsx) | CHAT-001 |
| [project/:id/context.tsx](../apps/mobile/app/project/%5Bid%5D/context.tsx) | PROJECT-002, PAGE-001 |
| [project/:id/handbook.tsx](../apps/mobile/app/project/%5Bid%5D/handbook.tsx) | PAGE-001 |
| [project/:id/overview.tsx](../apps/mobile/app/project/%5Bid%5D/overview.tsx) | PROJECT-001, TASK-007 |
| [project/:id/tasks.tsx](../apps/mobile/app/project/%5Bid%5D/tasks.tsx) | PROJECT-001, TASK-005 |
| [task/:id.tsx](../apps/mobile/app/task/%5Bid%5D.tsx) | TASK-001, TASK-002, TASK-003, TASK-006, TASK-007, TASK-008, TASK-009 |
| [gmail.ts](../packages/contracts/src/gmail.ts) | GMAIL-001 |
| [health.ts](../packages/contracts/src/health.ts) | WORKER-001 |
| [images.ts](../packages/contracts/src/images.ts) | TASK-007 |
| [modelSettings.ts](../packages/contracts/src/modelSettings.ts) | SETTINGS-001 |
| [review.ts](../packages/contracts/src/review.ts) | REVIEW-002 |
| [sync.ts](../packages/contracts/src/sync.ts) | SYNC-001, SYNC-002 |
| [turn.ts](../packages/contracts/src/turn.ts) | CHAT-006 |
| [workspace.ts](../packages/contracts/src/workspace.ts) | LOCAL-001, PROJECT-001 |

## Evidence

### AUTH-001

Sign in, isolate and sign out · [auth.ts](../apps/worker/src/auth.ts) · [Pairing](../apps/mobile/src/features/auth/AuthProvider.tsx) · [Guide](development/cloudflare-images.md#connect-your-workspace)

The unit test [keeps the code out of the deployment link and reuses it when pairing is retried](../apps/mobile/src/features/auth/CloudSetup.test.ts) with a mocked client. The web test [plan locally or go directly to AI chat setup](../e2e/web/cloud-setup.spec.ts) covers the disconnected fallback. Neither establishes live Clerk sign-in or deployed Worker access. See the [release checklist](development/app-store-release.md).

F1 · [rejects test-token outside STAGE=dev](../apps/worker/src/auth.test.ts) · [isolates each account workspace and retains its data when switching](../apps/mobile/src/db/database.test.ts)

No qualifying end-to-end assertion.

### AUTH-002

Confirm and retry permanent deletion · [AccountActions.tsx](../apps/mobile/src/features/settings/AccountActions.tsx), [UserSpace.ts](../apps/worker/src/UserSpace.ts) · [Guide](product.md#export-and-deletion)

F1 · [requires confirmation and retains a retry after incomplete deletion](../apps/mobile/src/features/settings/AccountActions.test.ts) · [keeps a pending request ID and failure metadata across repeated starts](../apps/worker/src/application/accountDeletion.test.ts)

No qualifying end-to-end assertion.

2026-12-15 follow-up · [Today list and Gmail update evidence](plans/today-tasks-in-conversation.md#implementation-evidence--2026-12-15) covers the revised list commands, details, source updates and legacy checkpoints. The linked run is separate from the original B1 snapshot.

### CHAT-001

Live task copies and list membership · [TaskThread.tsx](../apps/mobile/src/features/chat/TaskThread.tsx) · [Guide](product.md#tasks-inside-chat)

F1 · [collapses both historical and latest lists across a user message](../apps/mobile/src/features/chat/backlogList.test.ts) · [shares one pending write across five observers and reads committed state for each desired action](../apps/mobile/src/application/taskInteractions.test.ts)

B1 · [task edits and completion survive switching views and reload](../e2e/web/local.spec.ts) · [compact task entry and long descriptions survive resizing](../e2e/web/local.spec.ts)

M0 · [Task persistence across Conversation and Tasks](../e2e/native/task-journey.yaml)

### CHAT-002

Search messages and tasks · [ConversationSearch.tsx](../apps/mobile/src/features/chat/ConversationSearch.tsx) · [Guide](product.md#tasks-inside-chat)

F1 · [finds tasks and messages, with newer conversation matches first](../apps/mobile/src/features/chat/searchConversation.test.ts) · [opens a task and a conversation message from the result](../apps/mobile/src/features/chat/ConversationSearch.test.ts)

B1 · [search opens the saved task and handles empty results](../e2e/web/local.spec.ts) · [a missing development key leaves the saved message recoverable](../e2e/web/local.spec.ts)

### CHAT-003

Copy a reply snapshot · [DeliverableCard.tsx](../apps/mobile/src/features/chat/DeliverableCard.tsx) · [Guide](product.md#copy-and-files-from-chat)

F1 · [copies the exact copy-card text](../apps/mobile/src/features/chat/DeliverableCard.test.ts) · [keeps copy available and reports share errors](../apps/mobile/src/features/chat/DeliverableCard.test.ts)

No qualifying end-to-end assertion.

### CHAT-004

Read and deliver a text file · [DeliverableCard.tsx](../apps/mobile/src/features/chat/DeliverableCard.tsx), [textFile.web.ts](../apps/mobile/src/export/textFile.web.ts), [textFile.ts](../apps/mobile/src/export/textFile.ts) · [Guide](product.md#copy-and-files-from-chat)

F1 · [opens and shares a file card as text](../apps/mobile/src/features/chat/DeliverableCard.test.ts) · [downloads complete UTF-8 content with a safe filename and releases its URL](../apps/mobile/src/export/textFile.web.test.ts) · [cleans up when native sharing fails](../apps/mobile/src/features/chat/deliverableActions.test.ts)

No qualifying end-to-end assertion.

### CHAT-005

Insert task and project references · [mentions.ts](../apps/mobile/src/features/chat/mentions.ts) · [Guide](product.md#tasks-inside-chat)

F1 · [disambiguates duplicate titles with committed IDs, status and project context](../apps/mobile/src/features/chat/mentions.test.ts) · [rejects deleted/archived suggestions and changed queries; a rename uses the same current ID](../apps/mobile/src/features/chat/mentions.test.ts)

B1 · [duplicate task mentions insert the chosen committed ID](../e2e/web/local.spec.ts) · [duplicate project mentions preserve the selected identity](../e2e/web/local.spec.ts)

### CHAT-006

Recover and stop model turns · [chatClient.ts](../apps/mobile/src/sync/chatClient.ts), [supervisor.ts](../apps/worker/src/agent/supervisor.ts) · [Guide](product.md#settings-and-accounts)

F1 · [resumes a running turn from seq 1 and retains its ID if observation drops](../apps/mobile/src/sync/chatClient.test.ts) · [deduplicates request identity and persists scripted result](../apps/worker/src/agent/supervisor.test.ts)

No qualifying end-to-end assertion.

### CHAT-007

Dictate and send a command · [index.ts](../apps/mobile/src/features/dictation/index.ts) · [Guide](product.md#settings-and-accounts)

F1 · [sends the recorded base64 and MIME type and returns editable transcript text](../apps/mobile/src/features/dictation/whisper.test.ts) · [never starts recording after disposal while permission is unresolved](../apps/mobile/src/application/recordingLifecycle.test.ts)

No qualifying end-to-end assertion.

### CHAT-008

Manual capture with a receipt · [CaptureSheet.tsx](../apps/mobile/src/features/capture/CaptureSheet.tsx) · [Guide](product.md#tasks-inside-chat)

F1 · [commits task and receipt together, retries the same identity, and never partially publishes failure](../apps/mobile/src/application/threadCapture.test.ts)

No qualifying end-to-end assertion.

### CHAT-009

Generate or revise takeaway cards · [turn.ts](../apps/worker/src/agent/turn.ts) · [Guide](product.md#copy-and-files-from-chat)

F1 · [attaches a file card to the assistant message without writing a page](../apps/worker/src/agent/deliverables.test.ts) · [rejects empty, binary, oversized, and unsafe file names](../packages/core/src/deliverables.test.ts)

No qualifying end-to-end assertion.

### CHAT-010

Plan a day with the model · [dailyPlanning.ts](../apps/worker/src/agent/dailyPlanning.ts) · [Guide](product.md#tasks-inside-chat)

F1 · [reads an unprepared day without selecting backlog or writing events](../apps/worker/src/agent/dailyPlanning.test.ts) · [leaves no partial day when a later command fails domain validation](../apps/worker/src/agent/dailyPlanning.test.ts)

No qualifying end-to-end assertion.

### GMAIL-001

Connect, import and revoke Gmail · [ReviewSettings.tsx](../apps/mobile/src/features/chat/ReviewSettings.tsx), [gmail.ts](../apps/worker/src/application/gmail.ts) · [Guide](product.md#review-and-gmail)

F1 · [binds state once, imports bounded metadata and revokes server credentials](../apps/worker/src/application/gmail.test.ts) · [keeps failed revocation retryable while stopping imports](../apps/worker/src/application/gmail.test.ts)

The simulated test [Google sign-in brings only matching mail into project context, without creating work](../e2e/web/project-mail.spec.ts) covers the local flow, including the Morning review update linking to the matching project message. Live consent and revocation remain unverified.

### LOCAL-001

Unsigned workspace and local tools · [localDevChat.ts](../apps/mobile/src/sync/localDevChat.ts) · [Guide](product.md#settings-and-accounts)

F1 · [does not connect unsigned release builds even when a Worker URL is set](../apps/mobile/src/sync/localDevAuth.test.ts) · [writes a task when the model calls apply_changes](../apps/mobile/src/sync/localDevChat.test.ts)

B1 · [local profiles isolate saved data](../e2e/web/local.spec.ts) · [a missing development key leaves the saved message recoverable](../e2e/web/local.spec.ts) · [a scripted model tool saves one task and exports the journal](../e2e/web/local.spec.ts)

16 December browser check · [chat shows progress and confirms a task added to Today](../e2e/web/local.spec.ts) verifies tool feedback, the linked receipt, Today stack membership and Undo. The manual scheduling journey verifies the inline confirmation.

### NAV-001

Workspace navigation and quick switch · [WorkspaceShell.tsx](../apps/mobile/src/ui/WorkspaceShell.tsx) · [Guide](product.md#daily-stack-and-player)

F1 · [registers projects, routines, and settings without hiding them from the tab navigator](../apps/mobile/src/ui/tabsLayout.test.ts)

B1 · [resizing preserves drafts and adapts workspace navigation](../e2e/web/workspace-navigation.spec.ts) · [opening task details through Quick switch returns to the original field](../e2e/web/keyboard-focus.spec.ts)

The [web focus styles](../apps/mobile/src/ui/WorkspaceFocus.web.tsx) let page titles receive focus quietly. Keyboard indicators follow the visible control inside larger touch targets. Run `pnpm storyboard keyboard-focus.spec.ts` for [page entry keeps focus on the title or the rounded field](../e2e/web/keyboard-focus.spec.ts). The same spec checks that [modal keyboard focus wraps inside the visible panel](../e2e/web/keyboard-focus.spec.ts) and that [editing review minutes keeps the error visible and returns to Edit](../e2e/web/keyboard-focus.spec.ts).

Home opens Today with tasks, activities and breaks. The phone journey [first task goes from Today to Focus and completes without invented minutes](../e2e/web/workspace-navigation.spec.ts) checks cancellation and reload as well. Morning review edits tasks inline in the same plan. See the [Home guide](product.md#home-and-morning-review) and [delivery evidence](plans/morning-review.md#implementation-evidence).

### PAGE-001

Read, edit, pin, restore and discuss pages · [PageScreen.tsx](../apps/mobile/src/features/page/PageScreen.tsx) · [Guide](product.md#project-pages-and-history)

F1 · [renders every adjacent Markdown list line](../apps/mobile/src/features/page/PageScreen.test.ts) · [keeps edits visible and reports a save failure](../apps/mobile/src/features/page/PageScreen.test.ts) · [pins, restores a prior version, and routes Ask about this to the page](../apps/mobile/src/features/page/PageScreen.test.ts)

No qualifying end-to-end assertion.

### PLAYER-001

Track and adjust work intervals · [FocusScreen.tsx](../apps/mobile/src/features/player/FocusScreen.tsx) · [Guide](product.md#daily-stack-and-player)

F1 · [records paused boundaries, excludes paused time, and replaces reminders after resuming](../apps/mobile/src/application/stackPlayer.test.ts) · [retains committed timing state and does not schedule a reminder when a write fails](../apps/mobile/src/application/stackPlayer.test.ts)

B1 · [Today to Focus at ${width}px preserves playback controls](../e2e/web/local.spec.ts)

### PLAYER-002

Load and reuse routine templates · [RoutinesScreen.tsx](../apps/mobile/src/features/routines/RoutinesScreen.tsx) · [Guide](product.md#settings-and-accounts)

F1 · [retries an unchanged routine idempotently after decoding and legacy archived defaults](../packages/core/src/dailyStack.test.ts) · [restores the old routine at a fresh version and keeps instantiated days independent](../packages/core/src/dailyStack.test.ts)

B1 · [loading the same opening twice preserves one copy and a manual reorder](../e2e/web/local.spec.ts) · [daily activities persist separately and web reports reminder limits](../e2e/web/local.spec.ts)

### PLAYER-003

Change ambience independently · [ambientPlayback.ts](../apps/mobile/src/features/player/ambientPlayback.ts) · [Guide](product.md#daily-stack-and-player)

F1 · [keeps a perpetual loop and preserves phase while changing volume or mute](../apps/mobile/src/features/player/ambientPlayback.test.ts) · [pauses for dictation and resumes at the same position without replacing the scene](../apps/mobile/src/features/player/ambientPlayback.test.ts)

No qualifying end-to-end assertion.

### PLAYER-004

Manage allowance reminders · [reminders.ts](../apps/mobile/src/application/reminders.ts) · [Guide](product.md#phone-notifications)

F1 · [keeps committed playback successful when reminders are unavailable](../apps/mobile/src/application/stackPlayer.test.ts) · [cleans up a late old-account native schedule before installing the successor reminder](../apps/mobile/src/application/stackPlayer.test.ts)

No qualifying end-to-end assertion.

### PLAYER-005

Report unavailable reminders · [reminders.ts](../apps/mobile/src/application/reminders.ts) · [Guide](product.md#settings-and-accounts)

F1 · [keeps committed playback successful when reminders are unavailable](../apps/mobile/src/application/stackPlayer.test.ts)

B1 · [daily activities persist separately and web reports reminder limits](../e2e/web/local.spec.ts)

### PROJECT-001

Create, scope and archive projects · [ProjectsScreen.tsx](../apps/mobile/src/features/projects/ProjectsScreen.tsx), [ProjectSectionScreens.tsx](../apps/mobile/src/features/project/ProjectSectionScreens.tsx) · [Guide](product.md#project-pages-and-history)

F1 · [produces the same project identity offline and duplicate creation cannot erase later properties](../packages/core/src/projects.test.ts) · [shares project properties, bookmarks and task dates without quadrant coaching](../packages/core/src/buildContext.test.ts)

B1 · [a new project stays isolated from sample tasks](../e2e/web/local.spec.ts)

### PROJECT-002

Wrap up and curate knowledge · [curator.ts](../apps/worker/src/curator.ts), [ProjectSectionScreens.tsx](../apps/mobile/src/features/project/ProjectSectionScreens.tsx) · [Guide](product.md#project-pages-and-history)

F1 · [builds a global context with me brief, projects, and top open tasks](../packages/core/src/buildContext.test.ts)

No qualifying end-to-end assertion.

### REVIEW-001

Review and choose work offline · [ReviewPanel.tsx](../apps/mobile/src/features/chat/ReviewPanel.tsx), [review.ts](../apps/mobile/src/application/review.ts) · [Guide](product.md#review-and-gmail)

F1 · [persists a linked task, daily selection, decision and receipt in one transaction](../apps/mobile/src/application/review.test.ts) · [retains a dated deferral without creating work and rejects a stale choice](../apps/mobile/src/application/review.test.ts)

No qualifying end-to-end assertion.

### REVIEW-002

Schedule a daily invitation · [ReviewSettings.tsx](../apps/mobile/src/features/chat/ReviewSettings.tsx), [reviewSchedule.ts](../apps/worker/src/application/reviewSchedule.ts) · [Guide](product.md#review-and-gmail)

F1 · [finds local occurrences across DST and never schedules disabled reviews](../apps/worker/src/application/reviewSchedule.test.ts) · [persists one invitation across retry and rejects callbacks after disable](../apps/worker/src/application/reviewSchedule.test.ts)

No qualifying end-to-end assertion.

### SETTINGS-001

Manage an account model key · [ModelSettingsPanel.tsx](../apps/mobile/src/features/settings/ModelSettingsPanel.tsx), [modelSettings.ts](../apps/worker/src/application/modelSettings.ts) · [Guide](product.md#settings-and-accounts)

F1 · [saves an entered key and clears the secret after acknowledgement](../apps/mobile/src/features/settings/ModelSettingsPanel.test.ts) · [rejects ciphertext in another account or with another encryption secret](../apps/worker/src/application/modelSettings.test.ts)

No qualifying end-to-end assertion.

### SETTINGS-002

Manage a local development key · [localModelSettings.ts](../apps/mobile/src/features/settings/localModelSettings.ts) · [Guide](product.md#settings-and-accounts)

F1 · [saves and reads a key for the unsigned workspace without a worker](../apps/mobile/src/features/settings/localModelSettings.test.ts) · [removes the on-device key](../apps/mobile/src/features/settings/localModelSettings.test.ts)

B1 · [local credentials can be replaced and removed without entering the export](../e2e/web/local.spec.ts)

### SETTINGS-003

Author and remove saved skills · [SkillsSettingsPanel.tsx](../apps/mobile/src/features/settings/SkillsSettingsPanel.tsx) · [Guide](product.md#saved-skills)

F1 · [caps the body field at 1000 characters and saves through local commands](../apps/mobile/src/features/settings/SkillsSettingsPanel.test.ts) · [retains a rejected draft and prevents duplicate or reserved names](../apps/mobile/src/features/settings/SkillsSettingsPanel.test.ts)

B1 · [theme and skill changes survive reload](../e2e/web/local.spec.ts)

### SETTINGS-004

Persist theme and accent · [AppearanceSettings.tsx](../apps/mobile/src/features/settings/AppearanceSettings.tsx) · [Guide](product.md#settings-and-accounts)

F1 · [upgrades accent-only preferences and ignores unknown values](../apps/mobile/src/theme/theme.test.ts)

B1 · [theme and skill changes survive reload](../e2e/web/local.spec.ts)

### SETTINGS-005

Export the local event journal · [jsonl.ts](../apps/mobile/src/export/jsonl.ts) · [Guide](product.md#export-and-deletion)

F1 · [routes the complete JSONL event body through the platform adapter](../apps/mobile/src/export/jsonl.test.ts) · [requires confirmation and retains a retry after incomplete deletion](../apps/mobile/src/features/settings/AccountActions.test.ts)

B1 · [a scripted model tool saves one task and exports the journal](../e2e/web/local.spec.ts) · [local credentials can be replaced and removed without entering the export](../e2e/web/local.spec.ts)

### SETTINGS-006

Refresh usage and token allowance · [SettingsScreen.tsx](../apps/mobile/src/features/settings/SettingsScreen.tsx), [usage.ts](../apps/worker/src/agent/usage.ts) · [Guide](product.md#settings-and-accounts)

F1 · [replaces stale usage after a failed refresh and retries](../apps/mobile/src/features/settings/SettingsScreen.test.ts) · [parses streamed text, tool-call deltas, and usage](../apps/worker/src/agent/openrouter.test.ts)

No qualifying end-to-end assertion.

### SETTINGS-007

Ping the sync server · [SettingsScreen.tsx](../apps/mobile/src/features/settings/SettingsScreen.tsx) · [Guide](product.md#settings-and-accounts)

F1 · [reports ping failure and displays a successful retry](../apps/mobile/src/features/settings/SettingsScreen.test.ts)

No qualifying end-to-end assertion.

### SETTINGS-008

Persist automatic dictation sending · [autoSendPreference.ts](../apps/mobile/src/features/settings/autoSendPreference.ts) · [Guide](product.md#settings-and-accounts)

F1 · [loads dictation auto-send and retains the saved value on write failure](../apps/mobile/src/features/settings/SettingsScreen.test.ts)

The test [local settings hide dictation even after opening an old link](../e2e/web/local.spec.ts) verifies the disconnected fallback. A connected transcript and reload are still required to verify auto-send.

### SYNC-001

Replicate changes and recover outbox · [engine.ts](../apps/mobile/src/sync/engine.ts), [eventStore.ts](../apps/worker/src/eventStore.ts) · [Guide](product.md#local-first-and-sync)

F1 · [recovers the committed receipt after acknowledgement loss and preserves sequence on mixed retry](../apps/worker/src/eventStore.test.ts) · [rolls back remote events and cursor when the commit fails, and keeps cursor monotonic](../apps/mobile/src/db/database.test.ts)

No qualifying end-to-end assertion.

### SYNC-002

Reject incompatible journal readers · [user.ts](../apps/worker/src/http/user.ts), [engine.ts](../apps/mobile/src/sync/engine.ts) · [Guide](product.md#local-first-and-sync)

F1 · [rejects old readers before storage mutation and retains recovery advice](../apps/worker/src/http/user.test.ts) · [latches an HTTP upgrade rejection without acknowledging outbox data or retrying](../apps/mobile/src/sync/engine.test.ts)

No qualifying end-to-end assertion.

### TASK-001

Create and edit task details · [TasksScreen.tsx](../apps/mobile/src/features/tasks/TasksScreen.tsx), [TaskSheet.tsx](../apps/mobile/src/features/task/TaskSheet.tsx) · [Guide](product.md#task-field-guide)

F1 · [folds create and update events into task state](../packages/core/src/fold.test.ts) · [does not publish when durable commit fails](../apps/mobile/src/application/mutations.test.ts)

B1 · [task edits and completion survive switching views and reload](../e2e/web/local.spec.ts)

M0 · [Task persistence across Conversation and Tasks](../e2e/native/task-journey.yaml)

### TASK-002

Complete and reopen tasks · [taskInteractions.ts](../apps/mobile/src/application/taskInteractions.ts) · [Guide](product.md#tasks-inside-chat)

F1 · [shares one pending write across five observers and reads committed state for each desired action](../apps/mobile/src/application/taskInteractions.test.ts) · [retains committed status and shares retryable failure; missing/deleted refs cannot mutate](../apps/mobile/src/application/taskInteractions.test.ts)

B1 · [task edits and completion survive switching views and reload](../e2e/web/local.spec.ts)

M0 · [Task persistence across Conversation and Tasks](../e2e/native/task-journey.yaml)

### TASK-003

Edit description, checklist and priority · [TaskSheet.tsx](../apps/mobile/src/features/task/TaskSheet.tsx), [TaskTodosEditor.tsx](../apps/mobile/src/features/task/TaskTodosEditor.tsx) · [Guide](product.md#task-field-guide)

F1 · [persists text-only todos, skips no-ops and undoes the checklist without creating tasks](../apps/mobile/src/application/mutations.test.ts) · [does not publish a checklist when storage rejects its save](../apps/mobile/src/application/mutations.test.ts)

B1 · [descriptions, checklist and priority survive reopening](../e2e/web/local.spec.ts) · [compact task entry and long descriptions survive resizing](../e2e/web/local.spec.ts)

### TASK-004

Undo a batch and preserve later edits · [agentChange.ts](../apps/mobile/src/features/chat/agentChange.ts), [undo.ts](../packages/core/src/undo.ts), [mutations.ts](../apps/mobile/src/application/mutations.ts) · [Guide](product.md#settings-and-accounts)

F1 · [recovers every edit and distinct reason from only the current thread](../apps/mobile/src/features/chat/agentChange.test.ts) · [uses the earliest preimage for repeated writes and field provenance for away-and-back edits](../packages/core/src/undo.test.ts) · [keeps the saved batch available for undo when a later batch commit fails](../apps/mobile/src/application/mutations.test.ts)

B1 · [one recovered Undo reverses all tool rounds and protects a later edit](../e2e/web/local.spec.ts)

### TASK-005

Filter, sort and bulk assign tasks · [TaskToolbar.tsx](../apps/mobile/src/features/tasks/TaskToolbar.tsx) · [Guide](product.md#task-field-guide)

F1 · [combines status, date, project and search filters without losing recovery views](../packages/core/src/taskCatalog.test.ts) · [keeps Select and Complete separate, and completing does not change the selection](../apps/mobile/src/features/tasks/TaskCatalogRow.test.ts)

No qualifying end-to-end assertion.

### TASK-006

Resolve task cover fallbacks · [TaskCover.tsx](../apps/mobile/src/features/task/TaskCover.tsx) · [Guide](product.md#task-field-guide)

F1 · [falls back to the project and accepts a replacement after an image fails](../apps/mobile/src/features/task/TaskCover.test.ts) · [prefers an uploaded image, then a link, then email, then the project](../packages/core/src/taskCover.test.ts)

No qualifying end-to-end assertion.

### TASK-007

Upload and read private images · [ImageUploadButton.tsx](../apps/mobile/src/features/task/ImageUploadButton.tsx), [images.ts](../apps/worker/src/http/images.ts) · [Guide](product.md#image-storage-setup)

F1 · [attaches the stable URL only after upload, using the actual image bytes](../apps/mobile/src/features/task/ImageUploadButton.test.ts) · [does not attach a completed upload after the account changes](../apps/mobile/src/features/task/ImageUploadButton.test.ts)

No qualifying end-to-end assertion.

### TASK-008

Schedule separately from deadlines · [TaskSheet.tsx](../apps/mobile/src/features/task/TaskSheet.tsx), [dailyStack.ts](../apps/mobile/src/application/dailyStack.ts) · [Guide](product.md#scheduling-and-importance)

F1 · [stores schedule and deadline separately and undoes priority/schedule without changing the deadline](../apps/mobile/src/application/mutations.test.ts) · [does not partially add or unschedule when storage fails](../apps/mobile/src/application/dailyStack.test.ts)

B1 · [deferring tomorrow keeps the task and its deadline](../e2e/web/local.spec.ts) · [descriptions, checklist and priority survive reopening](../e2e/web/local.spec.ts)

### TASK-009

Delete and restore tasks · [TaskSheet.tsx](../apps/mobile/src/features/task/TaskSheet.tsx) · [Guide](product.md#task-field-guide)

F1 · [retains committed status and shares retryable failure; missing/deleted refs cannot mutate](../apps/mobile/src/application/taskInteractions.test.ts)

B1 · [a deleted task can be restored through the catalog after reload](../e2e/web/local.spec.ts)

### TODAY-001

Order, defer and remove commitments · [TodayScreen.tsx](../apps/mobile/src/features/today/TodayScreen.tsx) · [Guide](product.md#task-field-guide)

F1 · [transfers A then B atomically before tomorrow's email and preserves source actuals on retries](../packages/core/src/dailyStack.test.ts) · [rolls back an entire day transfer and interval close when the commit fails](../apps/mobile/src/db/database.test.ts)

B1 · [deferring tomorrow keeps the task and its deadline](../e2e/web/local.spec.ts) · [loading the same opening twice preserves one copy and a manual reorder](../e2e/web/local.spec.ts)

### TODAY-002

Add independent activities and breaks · [TodayScreen.tsx](../apps/mobile/src/features/today/TodayScreen.tsx), [dailyPolicy.ts](../packages/core/src/dailyPolicy.ts) · [Guide](product.md#task-field-guide)

F1 · [keeps skipped generated breaks suppressed and preserves manual resized breaks](../packages/core/src/dailyStack.test.ts) · [commits and hydrates every daily record kind without creating backlog tasks](../apps/mobile/src/db/database.test.ts)

B1 · [daily activities persist separately and web reports reminder limits](../e2e/web/local.spec.ts)

### TODAY-003

Correct recorded work time · [TodayScreen.tsx](../apps/mobile/src/features/today/TodayScreen.tsx) · [Guide](product.md#daily-stack-and-player)

F1 · [flags backwards clocks and supports explicit closed-interval correction](../packages/core/src/dailyStack.test.ts) · [restores a corrected duration without undoing the interval close or later entry edits](../packages/core/src/dailyStack.test.ts)

No qualifying end-to-end assertion.

### TRIAGE-001

Place, close and revisit priority cards · [PrioritisationCard.tsx](../apps/mobile/src/features/chat/PrioritisationCard.tsx) · [Guide](product.md#projects-and-priorities)

F1 · [opens Eisenhower without a model turn and freezes counts on Done](../apps/mobile/src/application/prioritisationSession.test.ts) · [keeps an unapproved slash on device until Approve and start](../apps/mobile/src/application/prioritisationSession.test.ts)

B1 · [priority board closes to a durable receipt and triage redirects](../e2e/web/local.spec.ts) · [place a task with /${method} on a compact screen](../e2e/web/local.spec.ts)

The [keyboard focus stays local and interrupted drags do not place tasks](../e2e/web/conversation.spec.ts) test and adjacent journeys exercise held pointer movement, cancelled and invalid drops, moving a task between stacks, Undo, keyboard entry and the saved quadrant after reload. [Screenshot review](development/feature-verification.md#conversation-screenshots) covers all six activities. Native acceptance is separate.

### TRIAGE-002

Approve and disable methods · [SettingsScreen.tsx](../apps/mobile/src/features/settings/SettingsScreen.tsx) · [Guide](product.md#projects-and-priorities)

F1 · [keeps an unapproved slash on device until Approve and start](../apps/mobile/src/application/prioritisationSession.test.ts) · [stores an approved prioritisation allow-list without rewriting other preference fields](../packages/core/src/dailyStack.test.ts)

B1 · [disabling a method requires approval before starting](../e2e/web/local.spec.ts)

### WORKER-001

Serve health on both aliases · [health.ts](../apps/worker/src/http/health.ts) · [Guide](development/feature-verification.md#connected-checks)

F1 · [serves the shared contract to a typed client on both existing paths](../apps/worker/src/http/health.test.ts) · [rejects undeclared health methods with a typed host failure](../apps/worker/src/http/health.test.ts)

S0 · [Health aliases, invalid method and anonymous upgrade](../e2e/service/health.mjs)

## Scenario ledger

Scenario key = spec basename + exact ID, including suffixes. Repeated CP identifiers stay qualified by filename. Each mapping names its primary outcome row; the IDs describe intended outcomes. A mapping alone earns no test points.

| Qualified scenario | Scenario | Primary outcome ID(s) |
|---|---|---|
| `chat-deliverables.spec.md#CD-01` | Copy puts the card text on the clipboard | CHAT-003 |
| `chat-deliverables.spec.md#CD-02` | A file card opens and shares as text | CHAT-004 |
| `chat-deliverables.spec.md#CD-03` | A one-off report is not written as a page | CHAT-009 |
| `chat-deliverables.spec.md#CD-04` | Image requests are declined | CHAT-009 |
| `chat-deliverables.spec.md#CD-05` | A legacy message without deliverables still renders | CHAT-003 |
| `chat-prioritisation.spec.md#CP-01` | Local Eisenhower opens without a model turn | TRIAGE-001 |
| `chat-prioritisation.spec.md#CP-02` | Confirm saves the staged quadrant | TRIAGE-001 |
| `chat-prioritisation.spec.md#CP-03` | Confirm freezes counts from the baseline | TRIAGE-001 |
| `chat-prioritisation.spec.md#CP-04` | Finish one activity before opening another | TRIAGE-001 |
| `chat-prioritisation.spec.md#CP-05` | The agent opens a method instead of interviewing | CHAT-006 |
| `chat-prioritisation.spec.md#CP-06` | An unapproved method stays on device | TRIAGE-001 |
| `chat-prioritisation.spec.md#CP-07` | Card pick ranks by which matters more | TRIAGE-001 |
| `chat-prioritisation.spec.md#CP-08` | Compact cards fill the thread pane | TRIAGE-001 |
| `chat-prioritisation.spec.md#CP-09` | Closed receipts stay a visual record | TRIAGE-001 |
| `chat-prioritisation.spec.md#CP-10` | The held task follows the pointer | TRIAGE-001 |
| `chat-prioritisation.spec.md#CP-11` | Activity entry keeps the decision in view | TRIAGE-001 |
| `conversation-prioritisation.spec.md#CP-01` | Capture work into the conversation | REVIEW-001 |
| `conversation-prioritisation.spec.md#CP-02` | Review competing work with explicit capacity | REVIEW-001 |
| `conversation-prioritisation.spec.md#CP-03` | Commit an explicit Today selection | REVIEW-001 |
| `conversation-prioritisation.spec.md#CP-04` | Retain a decision for later or waiting | REVIEW-001 |
| `conversation-prioritisation.spec.md#CP-05` | Reading and dismissing are distinct | REVIEW-001 |
| `conversation-prioritisation.spec.md#CP-06` | Stale and terminal work cannot partially change Today | REVIEW-001 |
| `conversation-prioritisation.spec.md#CP-07` | Undo preserves later decisions | REVIEW-001 |
| `conversation-prioritisation.spec.md#CP-08` | Source revisions converge across retry and delivery order | SYNC-001 |
| `conversation-prioritisation.spec.md#CP-09` | Bound review context and disclose coverage | REVIEW-001 |
| `conversation-prioritisation.spec.md#CP-10` | External instructions remain source evidence | REVIEW-001 |
| `conversation-prioritisation.spec.md#CP-11` | Manual review survives model unavailability | REVIEW-001 |
| `conversation-prioritisation.spec.md#CP-12` | Enable a quiet daily review invitation | REVIEW-002 |
| `conversation-prioritisation.spec.md#CP-13` | Schedule changes and absence do not flood the thread | REVIEW-002 |
| `conversation-prioritisation.spec.md#CP-14` | Connect Gmail and consider an imported message | GMAIL-001 |
| `conversation-prioritisation.spec.md#CP-15` | Revocation and account deletion stop producers | AUTH-002 |
| `conversation-prioritisation.spec.md#CP-16` | Old readers receive a compatibility response | SYNC-002 |
| `conversation-prioritisation.spec.md#CP-17` | Review controls preserve conversation continuity | REVIEW-001 |
| `daily-stack-player.spec.md#DSP-01` | Load the admin opening before the existing queue | PLAYER-002 |
| `daily-stack-player.spec.md#DSP-02` | Daily reordering preserves global task priority | TODAY-001 |
| `daily-stack-player.spec.md#DSP-03` | Templates and past days remain independent | PLAYER-002 |
| `daily-stack-player.spec.md#DSP-04` | Retrying a template does not duplicate its items | PLAYER-002 |
| `daily-stack-player.spec.md#DSP-05` | Play pause and resume record actual work | PLAYER-001 |
| `daily-stack-player.spec.md#DSP-06` | Overtime does not complete or fail the task | PLAYER-001 |
| `daily-stack-player.spec.md#DSP-07` | Extending a task shifts later projections | PLAYER-001 |
| `daily-stack-player.spec.md#DSP-08` | Later today preserves effort and can be repeated | TODAY-001 |
| `daily-stack-player.spec.md#DSP-09` | Tomorrow transfers the commitment without changing the task due date | TODAY-001 |
| `daily-stack-player.spec.md#DSP-10` | Multiple deferrals preserve order without duplicates | TODAY-001 |
| `daily-stack-player.spec.md#DSP-11` | A failed transfer leaves both days and the player consistent | TODAY-001 |
| `daily-stack-player.spec.md#DSP-12` | Context and remove-from-today do not delete the task | TODAY-001 |
| `daily-stack-player.spec.md#DSP-13` | Opening rituals precede carried work without displacing its priority | PLAYER-002 |
| `daily-stack-player.spec.md#DSP-14` | Daily preparation automatically includes configurable breaks | PLAYER-001 |
| `daily-stack-player.spec.md#DSP-15` | Dismissing an in-task break nudge does not pretend rest occurred | PLAYER-001 |
| `daily-stack-player.spec.md#DSP-16` | An accepted break interrupts and can resume the same task | PLAYER-001 |
| `daily-stack-player.spec.md#DSP-17` | Chat completion stops the same task in the player | PLAYER-001 |
| `daily-stack-player.spec.md#DSP-18` | Lock-screen recovery uses persisted interval boundaries | PLAYER-001 |
| `daily-stack-player.spec.md#DSP-19` | Account changes fence the old player and reminders | PLAYER-001 |
| `daily-stack-player.spec.md#DSP-20` | Offline playback overlap remains visible | PLAYER-001 |
| `daily-stack-player.spec.md#DSP-21` | Reminder denial does not prevent local playback | PLAYER-004 |
| `daily-stack-player.spec.md#DSP-22` | Old clients cannot silently discard new stack events | SYNC-002 |
| `daily-stack-player.spec.md#DSP-23` | Opening today assembles the daily inbox once | TODAY-001 |
| `daily-stack-player.spec.md#DSP-24` | Manual break editing is available directly in the stack | TODAY-002 |
| `daily-stack-player.spec.md#DSP-25` | Break reconciliation respects manual edits and removed boundaries | TODAY-002 |
| `daily-stack-player.spec.md#DSP-26` | Scene selection does not change the work session | PLAYER-003 |
| `daily-stack-player.spec.md#DSP-27` | Disabling automatic breaks still permits manual breaks | TODAY-002 |
| `daily-stack-player.spec.md#DSP-28` | Concurrent assembly and tomorrow transfers converge | TODAY-001 |
| `daily-stack-player.spec.md#DSP-29` | Dictation temporarily owns the shared audio session | CHAT-007 |
| `thread-task-widgets.spec.md#WTW-01` | Completing one of five copies updates every rendered copy | CHAT-001 |
| `thread-task-widgets.spec.md#WTW-02` | Reopening a different copy persists across reload | CHAT-001 |
| `thread-task-widgets.spec.md#WTW-03` | Repeated occurrences inside one reply remain independently rendered | CHAT-001 |
| `thread-task-widgets.spec.md#WTW-04` | Checking a task does not rewrite an earlier task selection | CHAT-001 |
| `thread-task-widgets.spec.md#WTW-05` | Metadata follows the current task rather than the message date | CHAT-001 |
| `thread-task-widgets.spec.md#WTW-06` | A pending save is shared across copies | CHAT-001 |
| `thread-task-widgets.spec.md#WTW-07` | A failed save does not publish a completed state | CHAT-001 |
| `thread-task-widgets.spec.md#WTW-08` | A late operation cannot leak into another account | CHAT-001 |
| `thread-task-widgets.spec.md#WTW-09-1` | An unresolved task reference stays visible | CHAT-001 |
| `thread-task-widgets.spec.md#WTW-09-2` | A deleted task reference offers explicit recovery | TASK-009 |
| `thread-task-widgets.spec.md#WTW-10` | Paging keeps a bounded presentation window | CHAT-001 |
| `thread-task-widgets.spec.md#WTW-11` | Cursor ties preserve legacy chat messages without duplicates | CHAT-001 |
| `thread-task-widgets.spec.md#WTW-12` | A remounted old widget resolves the current task state | CHAT-001 |
| `thread-task-widgets.spec.md#WTW-13` | Updates preserve my reading position in older history | CHAT-001 |
| `thread-task-widgets.spec.md#WTW-14` | A large reply does not defeat row virtualization | CHAT-001 |
| `thread-task-widgets.spec.md#WTW-15-1` | Plain message text stays readable | CHAT-001 |
| `thread-task-widgets.spec.md#WTW-15-2` | A standalone task reference renders as a live block | CHAT-001 |
| `thread-task-widgets.spec.md#WTW-15-3` | Bulleted task references preserve their order | CHAT-001 |
| `thread-task-widgets.spec.md#WTW-15-4` | Numbered task references preserve their order | CHAT-001 |
| `thread-task-widgets.spec.md#WTW-15-5` | A task reference in prose remains a compact link | CHAT-001 |
| `thread-task-widgets.spec.md#WTW-15-6` | Page and chat references retain supported navigation | PROJECT-001 |
| `thread-task-widgets.spec.md#WTW-15-7` | Malformed task references stay safe text | CHAT-001 |
| `thread-task-widgets.spec.md#WTW-16-1` | Web Escape dismisses task details to the original thread | CHAT-001 |
| `thread-task-widgets.spec.md#WTW-16-2` | Web Close dismisses task details to the original thread | CHAT-001 |
| `thread-task-widgets.spec.md#WTW-16-3` | Android Back dismisses task details to the original thread | CHAT-001 |
| `thread-task-widgets.spec.md#WTW-16-4` | iOS sheet dismissal returns to the original thread | CHAT-001 |
| `thread-task-widgets.spec.md#WTW-17` | Navigate from task details to its associated project | PROJECT-001 |
| `thread-task-widgets.spec.md#WTW-18` | A task detail link works without prior navigation history | TASK-001 |
| `thread-task-widgets.spec.md#WTW-19` | Offline manual capture creates a task and its durable receipt together | CHAT-008 |
| `thread-task-widgets.spec.md#WTW-20-1` | A failed task write rolls back the receipt batch | CHAT-008 |
| `thread-task-widgets.spec.md#WTW-20-2` | A failed receipt write rolls back the task batch | CHAT-008 |
| `thread-task-widgets.spec.md#WTW-21-1` | Show tasks explains an empty local selection | CHAT-001 |
| `thread-task-widgets.spec.md#WTW-21-2` | Show tasks presents every task in a small local selection | CHAT-001 |
| `thread-task-widgets.spec.md#WTW-21-3` | Show tasks reports the remaining tasks beyond its limit | CHAT-001 |
| `thread-task-widgets.spec.md#WTW-22-partial` | An incomplete streamed reference stays text | CHAT-006 |
| `thread-task-widgets.spec.md#WTW-22-resolved` | A complete streamed reference resolves to a live widget | CHAT-006 |
| `thread-task-widgets.spec.md#WTW-22-durable` | A durable reply replaces its transient presentation once | CHAT-006 |
| `thread-task-widgets.spec.md#WTW-23` | Recovering a turn retains a single durable reply | CHAT-006 |
| `thread-task-widgets.spec.md#WTW-24` | Turn Undo preserves later manual status edits across task copies | TASK-004 |
| `thread-task-widgets.spec.md#WTW-25-1` | Checking an open task completes it | TASK-002 |
| `thread-task-widgets.spec.md#WTW-25-2` | Checking an in-progress task completes it | TASK-002 |
| `thread-task-widgets.spec.md#WTW-25-3` | Unchecking a completed task reopens it as todo | TASK-002 |
| `thread-task-widgets.spec.md#WTW-26` | Conversation has no expanding task region | CHAT-001 |
