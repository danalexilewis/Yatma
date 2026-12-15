---
type: plan
id: plans-today-tasks-in-conversation
title: "Today tasks and Yatma updates in Conversation"
status: mixed
summary: "Today list and task-specific updates in Conversation with browser and focused-test evidence."
tags:
  - yatma
  - conversation
  - today
---

# Today tasks and Yatma updates in Conversation

Planning date 2026-12-15

## Outcome

Conversation quietly shows the tasks planned for today in a compact list. Open a row to see the task in the existing detail sheet. When Yatma has a task-specific update, a speech bubble at the far right opens the update and its source. The composer stays available while browsing.

The first delivery covers the personal Conversation and updates from Gmail items already linked to a task. A follow-on connects new emails to existing work through the current Gmail import. The Today tab keeps its planning, routine, and player controls. This plan replaces the `/list` and `/list today` activity entry points. [Earlier Conversation plan](conversation-experience.md#delivery-checklist)

## Current behavior in the working tree

| Area | Repository evidence |
| --- | --- |
| Listing | [ThreadComposer](../../apps/mobile/src/features/chat/ThreadComposer.tsx) sends `/list` to an open-backlog review and `/list today` to a Today review. [useConversationActivity](../../apps/mobile/src/features/chat/useConversationActivity.ts) freezes membership, checkpoints drafts, and saves receipts. [ChatDetailScreen](../../apps/mobile/src/features/chat/ChatDetailScreen.tsx) swaps the composer for the activity dock. [backlogList](../../apps/mobile/src/features/chat/backlogList.ts) can also auto-expand the newest bulk list in history. |
| Today membership | [PlayerProvider](../../apps/mobile/src/features/player/PlayerProvider.tsx) supplies the planning date and day ID used by Today. [Daily policy](../../packages/core/src/dailyPolicy.ts) reconciles entries from `scheduledDate` and preserves day order. The existing [review selector](../../apps/mobile/src/features/chat/taskReview.ts) reads pending entries only, so it can miss tasks scheduled before the day is created. [TodayScreen](../../apps/mobile/src/features/today/TodayScreen.tsx) can assemble a day on entry. |
| Details | [useTaskNavigation](../../apps/mobile/src/features/task/useTaskNavigation.ts) opens the task by permanent ID through the existing [task route](../../apps/mobile/app/task/%5Bid%5D.tsx), including focus restoration on web. [TaskSheet](../../apps/mobile/src/features/task/TaskSheet.tsx) reads live task state. |
| Gmail | The [Worker adapter](../../apps/worker/src/application/gmail.ts) imports inbox pages. [Intake](../../apps/worker/src/application/intake.ts) journals each new email as an unlinked review item and posts a generic receipt. [Review items](../../packages/core/src/review.ts) already carry source identity, revision, excerpt, source link and an optional task ID. [Choose Today](../../apps/mobile/src/application/review.ts) can link an item while creating its task. General matching of new email to an existing task is missing. Real Google OAuth and deployed import still have an [acceptance gate](../development/gmail.md#real-acceptance-checklist). |

## First delivery

1. Add a single live **Today** section at the latest end of the personal Conversation. Show all scheduled open tasks on entry within the thread scroll and preserve the viewport for people reading history. Both slash commands reveal this same section and clear the input on success. Show “No tasks planned for today” when ready and empty. Keep bulk task-only transcript lists collapsed until expanded, including the latest one. Preserve prose refs, individual task cards, saved review receipts, and already saved activity drafts so users can finish or discard them.
2. Show open tasks scheduled for the current planning date. Use committed pending day-entry order where it exists. Append remaining scheduled tasks using the same task-position order that daily reconciliation uses to add them. A deadline, routine entry, or backlog position alone never qualifies a task. Reading the section has zero journal writes, including when today's day has yet to be created. Reflect clock rollover, rescheduling, reordering, rename, completion, and sync from the current account.
3. Give the title area and the trailing update button separate targets. The title area opens the existing task sheet. The speech bubble uses a compact glyph and the existing 44-point target convention, with an accessible name such as “Updates from Yatma for Renew supplier quote.” Open the task sheet at an **Updates from Yatma** section when the bubble is activated. Show a short source-backed text excerpt, source label, and original email link. Keep the detail section available after reading, and show the bubble whenever the task has a qualifying linked update. This first version uses availability as the signal. It has no unread count or automatic read receipt. Reserve trailing space only on rows with updates. Use stable task IDs and keep the text readable at narrow widths and larger text sizes. [W3C target size guidance](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) · [React Native 0.88 accessibility](https://reactnative.dev/docs/0.88/accessibility)

## Interfaces

| Boundary | Provider and consumer | Inputs, outputs, and invariants |
| --- | --- | --- |
| Today projection | Proposed pure selector beside [dailyStack](../../packages/core/src/dailyStack.ts), consumed by the Conversation using the existing [planning clock](../../apps/mobile/src/features/player/PlayerProvider.tsx). | Committed tasks and day entries plus explicit planning date/day ID in. Ordered, unique task IDs out. Exclude done and deleted tasks, breaks, and standalone activities. Keep scheduled tasks visible before day assembly. |
| Task details and update | Conversation row → [task navigation](../../apps/mobile/src/features/task/useTaskNavigation.ts) → [TaskSheet](../../apps/mobile/src/features/task/TaskSheet.tsx). | Permanent task ID and an optional Updates opening target. Existing callers can pass just the ID. The sheet resolves current data and handles missing or deleted tasks through the existing unavailable state. Normal detail entry still starts at the top. Return focus to the originating control when it still exists, with the Today heading as the fallback. |
| Task update projection | Committed review items in the existing fold → Conversation bubble and task sheet. | Current account and task ID in. Stable update ID, bounded plain-text excerpt, source label/link and receipt time out. Use non-dismissed, explicitly linked Gmail review items for the first producer. Sort newest first with a stable tie-break. Reimports reuse item identity. Keep source content out of task titles, notes, and chat messages generated for this feature. Use linked review items even if Gmail disconnects, following existing import retention. |
| Email linkage | Existing Needs review action and later Worker intake → existing review writer and synced projection. | An explicit task selection links an imported item with `review.link` and its expected version. The follow-on may link later distinct messages when a single confirmed mailbox/thread binding resolves to a live task. Unmatched, ambiguous, or conflicting items remain in Needs review. Commit links through the existing mutation path. Task fields, scheduling, and timers have separate commands. |

The projection is enough for the first delivery. A separate notifications API or event stream would duplicate the committed review state. Keep provider calls and matching in the Worker when automatic linkage is added. Reuse the [Gmail contract](../../packages/contracts/src/gmail.ts) for import and the existing event sync for linked updates.

## Implementation tasks

- [x] **T1 · Verify the Today projection.** No prerequisites. Add the selector using the same planning date and day-order rules as Today. Check scheduled-before-day-creation, legacy tasks without a schedule, reordered entries, duplicate/stale entries, active and completed tasks, and rollover. Verify the read issues zero mutations.
- [ ] **T2 · Render the compact Conversation list.** After T1. Wire [ChatDetailScreen](../../apps/mobile/src/features/chat/ChatDetailScreen.tsx), [TaskThread](../../apps/mobile/src/features/chat/TaskThread.tsx), the slash parser, and [ThreadComposer](../../apps/mobile/src/features/chat/ThreadComposer.tsx). Retire review-draft creation through both list commands while retaining draft restoration and receipt decoding. Verify empty and long days, both aliases offline, full membership after reload, the absence of a new activity dock or duplicate list, and stable transcript position when background sync changes Today.
- [ ] **T3 · Show and open task updates.** After T2. Project linked Gmail items into the trailing Yatma bubble and the update section of the existing task sheet. Open the same task from the row and bubble, with distinct destinations inside the sheet. Check tasks with zero, one and several updates, dismissed and unlinked items, duplicate import, a task moved out of Today and back, account switch, and source links. Use a committed linked review item for the fixture and exercise the existing Choose Today flow as the first real producer.
- [ ] **T4 · Check the first delivery across platforms.** After T3. Update expectations in [Conversation web journeys](../../e2e/web/conversation.spec.ts), [local web journeys](../../e2e/web/local.spec.ts), [keyboard journeys](../../e2e/web/keyboard-focus.spec.ts), and the [native task journey](../../e2e/native/task-journey.yaml) that currently use `/list` as a backlog editor. Verify tapping/keyboard activation, sheet focus and return, long titles, and light/dark layouts at phone, tablet, and desktop widths. Cover reopening history and finishing a pre-existing review draft. Run focused tests, package typechecks and relevant Playwright journeys, then record separate native evidence. Update the [product guide](../product.md#tasks-inside-chat) and [feature evidence](../feature-index.md#chat-001).
- [x] **T5 · Let users link imported mail to existing work.** After T3. Add a targeted **Link to task** action in Needs review using the existing task lookup and `review.link`. Verify a linked message produces exactly one update in the selected task's details and a bubble whenever that task is on Today. A stale or conflicting link leaves the item available for review. Verify the link leaves task fields and the plan intact.
- [ ] **T6 · Harvest later replies from confirmed Gmail threads.** After T5. Carry Gmail's `threadId` through Worker intake and persist the minimum binding metadata needed to resolve a later message within the same connected mailbox/account. Establish a binding through an explicit user choice. Compare provider message time to the anchor message so older imports cannot masquerade as a new reply. Use immutable Gmail message identity to deduplicate, with the existing source revision handling metadata changes. Resolve the link against committed state inside the serialized write and commit intake and linkage together. Matched updates appear on the task without a new generic Conversation receipt. Unmatched mail keeps the current Needs review flow. Verify same-thread, same-subject/different-thread, two possible tasks, older and repeated imports, deleted task, disconnect/account change and sync to another client. Start with existing manual import and prove the flow in a configured test mailbox before enabling matching in shared environments. [Gmail message resource](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages)

## Risks and delivery

Ratings are qualitative planning judgments.

| Risk | Likelihood | Impact | Mitigation and task | Remaining concern |
| --- | --- | --- | --- | --- |
| Missing day entries or rollover show an incomplete or stale plan. | Medium, because the current review requires a materialized day | High | Use explicit planning date, scheduled membership and stored order. Test before and after reconciliation in T1–T2. | Validate timezone changes on a running native app. |
| The latest list obscures chat or unexpectedly shifts the viewport. | Medium, because the thread already manages pagination and bottom anchoring | Medium | Use one compact section, explicit expansion and existing scroll behavior in T2–T4. | Check a long synced list while scrolled into history. |
| Compact trailing control is hard to activate or opens the wrong destination. | Medium on narrow screens | Medium | Use separate targets, labels and focus return in T3–T4. | Verify with VoiceOver and TalkBack on devices. |
| Reimports or ambiguous threads attach a duplicate or misleading update. | Medium with paginated and overlapping imports | High | Reuse immutable message identity, require confirmed mailbox/thread linkage and send unresolved items through Needs review in T5–T6. Treat email text as source evidence and render it as plain text. | Shared threads can cover several tasks and may require a manual link. |

Ship T1–T4 without a new event type or data migration. Keep existing transcript history readable and retain the draft checkpoint shape for in-flight reviews. Verify with `pnpm test`, the touched package typechecks, `pnpm check:boundaries` and focused `pnpm test:web` cases. Record native device and connected Gmail results separately from fixture and web results. T6 needs a compatible reader or Worker-private metadata design before relying on any new persisted binding. If matching is disabled, future messages return to Needs review and existing links remain available.

## Assumptions and sources

The plan treats “today tasks” as open tasks on the current planning date and uses a standing Conversation section with every open task for the day. The notification is in-app. The task sheet is the place to read updates. Existing linked Gmail excerpts make the first delivery usable with or without automatic matching. The follow-on uses manual Gmail imports, and the evidence from a test mailbox determines whether broader matching is justified. These choices leave no open product decision for T1–T4.

Consulted 2026-12-15.

- [GOV.UK Service Manual on writing user stories](https://www.gov.uk/service-manual/agile-delivery/writing-user-stories) informs the observable outcomes and checklist evidence.
- [W3C WCAG 2.2 target-size guidance](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) informs spacing between adjacent actions. [React Native 0.88 accessibility](https://reactnative.dev/docs/0.88/accessibility) supports separate labels and focusable actions on the app's React Native version line. Device behavior still needs verification.
- [Gmail message resource](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages) documents immutable message IDs, thread IDs, internal timestamps, snippets, and history revisions used to plan email linkage.

## Implementation evidence · 2026-12-15

| Task | State | Evidence and remaining acceptance |
| --- | --- | --- |
| T1 | Verified locally | [Scheduled selection](../../packages/core/src/dailyStack.ts) and [tests](../../apps/mobile/src/features/chat/taskReview.test.ts) cover ordering, duplicates, incomplete days and date changes. |
| T2 | Implemented, web checked | [ConversationToday](../../apps/mobile/src/features/chat/ConversationToday.tsx) uses the planning clock and committed state. Both commands jump to the same full list offline. The thread keeps the existing viewport policy. A connected background-sync scroll check remains open. |
| T3 | Implemented, web checked | [Task updates](../../apps/mobile/src/features/task/TaskUpdates.tsx) and [review checks](../../apps/mobile/src/application/review.test.ts) cover linked updates, source links, dismissal and account-scoped selection. The [keyboard journey](../../e2e/web/keyboard-focus.spec.ts) checks focus after closing details. Real account switching remains open. |
| T4 | Web checked, native pending | [Conversation tests](../../e2e/web/conversation.spec.ts) use local SQLite fixtures for older checkpoints and Gmail. Screenshots cover 390, 744 and 1280 pixels in light and dark modes. [Native journey](../../e2e/native/task-journey.yaml) updated. Maestro was unavailable, the booted iOS simulator lacked com.yatma.app and adb reported no Android device. |
| T5 | Verified locally | Needs review supports search and linking to an open task. Web checks cover adding the task to Today afterwards. Mutation tests cover stale choices, unchanged scheduling and Undo. |
| T6 | Implemented behind an opt-in flag, connected acceptance pending | [Worker intake tests](../../apps/worker/src/application/intake.test.ts) cover serialized concurrent import, event replay, matching, ambiguity, repeated pages and mailbox boundaries. Optional review fields carry Gmail thread ID, internal date and automatic-match provenance. Only committed user links establish anchors. [Gmail setup](../development/gmail.md#task-updates-on-import) describes the test-mailbox gate. The local environment lacked OAuth settings and a configured sync endpoint. |

Local checks used Node 24.24.0 and pnpm 11.10.0. `pnpm test` passed 591 tests
in 109 files. `pnpm -r typecheck` passed all four packages. `pnpm check:boundaries`,
`pnpm check:features` and `pnpm check:specs` passed. The focused `pnpm test:web`
run passed 10 Chromium journeys across Conversation, keyboard focus and local
persistence. The run used port 8527 and an isolated output directory because the
default port was occupied. The integration also flattened the cloud welcome
button style for Expo Router and restored web focus after route activation.
