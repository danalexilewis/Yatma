---
type: plan
id: plans-morning-review
title: "Home and morning review"
status: mixed
summary: "Home and morning planning review with typed and voice previews, local evidence, and device gates."
tags:
  - yatma
  - home
  - dictation
---

# Home and morning review

Planning date 2026-12-15

## Outcome and scope

Yatma opens to Home on a normal launch. The Yatma mark brings people back to the same screen, with a Home tab on compact layouts. Home shows today's list throughout the day. From a configurable local time, Home offers **Review today's tasks** until the user finishes the day's review. In review, people can talk through the list, approve additions suggested by Yatma, take work off today, and change the order. They can also do the whole review by touch or keyboard.

## The experience

- **Home.** Show the date, a short greeting while the morning review is due, and the ordered task list. On wide screens, keep the list in a centered reading column. On phones, give the list the available width with comfortable margins. Use Yatma's existing light and dark surfaces, a restrained accent, generous spacing, and still visuals. Keep task titles readable at larger text sizes. Show “No tasks planned for today” once the workspace is ready if the list is empty. Spark's opening screen informs the quiet pacing. [Spark Home Screen](https://sparkmailapp.com/how-to-spend-less-time-checking-email-mac)
- **Review.** Open inline so the list stays visible as the user talks. Keep committed tasks first and show **Suggested for today** below them, with a short reason per suggestion. Offer **Talk through your list** with a labelled mic and explicit stop and cancel controls. Example: “Leave the supplier quote for later, add the budget check, and put payroll first.” On stop, show an editable transcript. **Preview changes** shows the named tasks and proposed changes. Where a title is ambiguous, let the user pick the task or revise the transcript. **Apply changes** saves the confirmed actions. The user can repeat this as they work through the list.
- **Manual review.** Use the same review actions from labelled row controls. **Add to today** approves a suggestion, **Remove from today** returns a task to the unscheduled list, and **Move up / Move down** changes today's order. These actions preserve deadlines and task status. If a task is in an active work interval, direct the user to Today to stop it before removing it. Announce recording, processing, errors, and saved changes without moving focus. Avoid a pulsing mic or automatically played audio. [W3C on reordering without dragging](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html) · [W3C on status messages](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html)
- **Finish.** **Finish review** returns to Home's simple Today list with a quiet link to review again. Leaving mid-review keeps the automatic prompt eligible. Saved edits survive re-entry. Resolve any unapplied changes explicitly before finishing, and let the user finish without acting on every suggestion. The existing Today surface remains the way into routines, timers, and focus.

## Current state in the working tree

| Area | Repository evidence |
| --- | --- |
| Landing and navigation | The [root tab](../../apps/mobile/app/%28tabs%29/index.tsx) opens the permanent Conversation through [NowScreen](../../apps/mobile/src/features/now/NowScreen.tsx). [WorkspaceNavigation](../../apps/mobile/src/ui/WorkspaceNavigation.tsx) currently labels that destination Conversation and renders the desktop leaf mark as decoration. The [tab layout](../../apps/mobile/app/%28tabs%29/_layout.tsx), [workspace switcher](../../apps/mobile/src/ui/WorkspaceShell.tsx), and [root capture shortcut](../../apps/mobile/app/_layout.tsx) also rely on root navigation. The [chat tab alias](../../apps/mobile/app/%28tabs%29/chat.tsx) redirects to root today. |
| Today's tasks | [PlayerProvider](../../apps/mobile/src/features/player/PlayerProvider.tsx) has an account-scoped planning clock and foreground refresh. [ConversationToday](../../apps/mobile/src/features/chat/ConversationToday.tsx) already reads [selectTodayTasks](../../packages/core/src/dailyStack.ts), which uses scheduled open tasks and existing day order, including tasks whose entries have yet to be created. [TodayScreen](../../apps/mobile/src/features/today/TodayScreen.tsx) is the assembly and playback surface. |
| Reviews and suggestions | [ReviewSettings](../../apps/mobile/src/features/chat/ReviewSettings.tsx) configures a [Worker schedule](../../apps/worker/src/application/reviewSchedule.ts) for posting Conversation invitations. [Review items](../../packages/core/src/review.ts) cover capture and Gmail. The [review mutation](../../apps/mobile/src/application/review.ts) atomically adds an approved inbound item to Today. There is no dedicated producer of morning task suggestions in these paths. |
| Voice and writes | [useDictation](../../apps/mobile/src/features/dictation/index.ts) records audio, guards interruptions, and calls the Worker for transcription. [Conversation](../../apps/mobile/src/features/chat/ChatDetailScreen.tsx) can auto-send a transcript into its ordinary agent flow. [The day tool](../../apps/worker/src/agent/dailyPlanning.ts) writes changes directly. The [local writer](../../apps/mobile/src/application/mutations.ts) already plans batches and makes undoable commits. |

## First delivery and design decisions

**Morning time.** Default to 08:00 device-local time, with an editable time and a toggle under **Settings → Morning review**. Use the same device timezone and calendar date as Today. Before the cutoff, show Home with a quiet manual review entry. From the cutoff until midnight, prompt for the current date if it has not been finished. A review finished early counts for that date. Recheck on cold launch, foreground or web visibility return, while Home is open, and after settings changes. When a local time is skipped for daylight saving, use the first valid minute after it. Use the first occurrence of a repeated time. The scheduled transition changes Home in place and leaves a user working on another route where they are. There are no notifications in this delivery. The app uses React Native's foreground event as one clock refresh signal. [React Native 0.88 AppState](https://reactnative.dev/docs/0.88/appstate)

**Suggestions.** Start with a rule that also works offline. Yatma proposes up to three still-open tasks scheduled in the previous seven local calendar days, newest scheduled day first with existing task order for ties. Label each with its previous date. Exclude tasks with active work intervals. Compute the suggestions from committed tasks when reviewing, so opening Home makes zero plan writes. Approval schedules the existing task for today. Leaving a suggestion alone preserves its previous schedule. This gives users system-suggested additions without requiring inbound mail or a background model. The limit and lookback are first-release choices. Gmail and capture continue through the existing review flow.

**Voice.** Reuse tap-to-record dictation. During review, always return the transcript for editing and confirmation, regardless of the Conversation auto-send preference. The first version supports short spoken passes over several tasks and day-order changes such as “first” or “before Payroll.” It changes daily order only. Pause before applying a preview if the day, account, task versions, or relative order have changed. Keep the task list and manual controls useful while offline or when permission or transcription fails. Explain at the mic that recording uses connected transcription. Clear temporary audio when it is no longer needed and keep the transcript out of Conversation history. Verify the installed Expo Audio 58.0.9 behavior directly, especially browser MIME handling and interruption. [Expo Audio for SDK 58](https://docs.expo.dev/versions/v58.0.0/sdk/audio/) · [MDN on browser recording formats](https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder/mimeType)

## Interfaces

| Boundary | Provider, consumer, and contract |
| --- | --- |
| Navigation | Home owns `/` via the index route, and the existing permanent Conversation moves to `/chat` under the same thread identity. Update redirects and entry points according to their intent. Explicit links to tasks, Conversation, projects, and capture retain their destinations. Audit callback and shortcut behavior and keep logo, compact tab, switcher, and focus behavior aligned. SDK 58 resolves the index for `/`. [Expo Router SDK 58 migration guide](https://docs.expo.dev/router/migrate/sdk-57-to-58/) |
| Clock and settings | Home and Settings consume a proposed account-fenced mobile adapter over [workspace metadata](../../apps/mobile/src/db/database.ts). It stores an enabled flag, local time, and bounded per-date completion markers. Use the existing storage transaction and verify the expected workspace inside the lock. Read and save errors get a retry. Keep this presentation state local to the workspace copy for v1. Task changes use normal sync. The Worker invitation schedule remains independent and its settings label should identify it as a Conversation invitation. |
| Today and review mutations | Home reads `selectTodayTasks` via the planning clock and uses a proposed pure carryover selector alongside it. Both return stable task IDs. The review app service converts explicit approval, unscheduling, and relative-order intents into existing scheduling and day commands. Use `day.ensure`/reconciliation in a reorder batch when entries are missing and resolve the target against committed day order, including any non-task entries. Run snapshot and active-work checks inside the serialized writer. Apply one confirmed voice preview as one batch with the existing undo path. An invalid or stale action leaves the entire batch unapplied. |
| Voice interpretation | The existing dictation hook returns editable text. Prefer a proposed read-only operation in its own `@yatma/contracts` area, authenticated and mounted in the Worker, using the existing model gateway and accounting. Send the bounded transcript and just the displayed task/suggestion IDs, labels, versions, and order needed to interpret it, with explicit planning date and timezone. Return only validated action proposals or clarification, using a shared core Effect schema adapted to Standard Schema. The proposal path has no mutation tools. The mobile review service checks the allowlisted action types and visible IDs before preview and checks freshness again on apply. Ordinary `chat.send` and `plan_day` have write capabilities and would require a separate enforced mode to serve this preview. Audio stays on the existing transcription transport. |

## Implementation tasks

- [ ] **T1 · Verify routes, persistence, and voice compatibility.** No prerequisites. Trace `/` and `/chat` callers, workspace metadata and mutation locking, provider credentials and model usage, and the dictation round trip with the installed packages. Record the proposed route mapping and review action schema. Prove that a read-only interpreter can return a preview without task or chat events. Check actual iOS, Android, and browser recording formats against the configured transcription provider. Identify any target that still needs a host adapter fix before advertising voice there.
- [ ] **T2 · Land on Home with live tasks.** After T1. Add the Home screen at the root and wire the logo, compact Home tab, switcher, and explicit Conversation destination. Reuse today's clock and selector and the current task detail route. Verify normal launch, existing deep links, capture, keyboard focus return, and an unassembled day. Opening Home and task-list refreshes produce zero new plan events.
- [ ] **T3 · Add morning eligibility and settings.** After T1–T2. Implement the local-time policy, account-scoped preference and completion storage, and Home's inline mode. Verify before and after the configured time, running across cutoff, reopening after finish, midnight, repeated and skipped DST times, timezone change, and offline launch. Check workspace isolation and persistence across reload and web tabs, including save failure.
- [ ] **T4 · Implement manual review and carryovers.** After T2–T3. Add the deterministic suggested list and shared review app service. Prove that approval schedules the same task once, removal only clears today's commitment, reorder matches Today, and Undo restores the prior plan. Verify edits against a day with no entries, existing activities, active work, a removed task, and a concurrent schedule change. Finish only after the last confirmed batch has committed.
- [ ] **T5 · Add the voice pass.** After T1 and T4. Wire tap, stop, editable transcript, preview, clarification, and apply on Home. Verify one utterance that approves, removes, and reorders several named tasks. Use scripted responses for duplicate names, unknown IDs, invalid actions, retries and stale previews. Prove zero writes before explicit apply and one undoable batch after it. Check permission denial, cancellation, interrupted audio, service failure, and late results during navigation or workspace switch.
- [ ] **T6 · Verify delivery and update evidence.** After T2–T5. Extend the [web navigation](../../e2e/web/workspace-navigation.spec.ts), [Conversation](../../e2e/web/conversation.spec.ts), and [native journey](../../e2e/native/task-journey.yaml) coverage. Review light and dark Home and review states at 390, 744, and 1280 pixels and with enlarged text. Check keyboard and screen-reader use, distinct labelled targets with the app's 44-point convention, and no automatic playback. Run focused tests, touched package typechecks, `pnpm check:boundaries`, `pnpm check:features`, and relevant web journeys. Record real mic acceptance separately from scripted responses and update the [product guide](../product.md) and [feature index](../feature-index.md). [W3C on target sizing](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)

## Risks and rollout

Ratings are qualitative planning estimates.

| Risk | Likelihood | Impact | Mitigation and task | Remaining concern |
| --- | --- | --- | --- | --- |
| Moving Conversation off root breaks callers that silently redirect there. | High, given the current aliases | High | Audit per caller in T1, verify capture, deep links, back stack, and navigation in T2 and T6. | Older bookmarks to bare `/` will open Home. |
| A clock, workspace, or settings change prompts twice or shows another workspace's review. | Medium on resume and switching | Medium | Use the same planning date as Today, explicit timezone, scoped completion storage, and fenced writes in T3. | Separate devices can each prompt for the same day. |
| Speech resolves to the wrong task or a concurrent edit invalidates a preview. | Medium with similar task names and sync | High | Use stable IDs, clarification, explicit confirmation, and fresh checks under the writer lock in T4–T5. | Natural-language quality needs a real provider pass. |
| Mic access, media encoding, or provider setup blocks transcription. | Medium across platforms | Medium | Check recording and decoding early in T1. Verify recovery and manual review in T5–T6. | Platform support depends on the actual recording and deployment. |

Ship Home and the manual review without rewriting existing tasks, threads, or journal history. Gate connected voice on the platform and provider evidence from T6. If the interpreter is unavailable, keep the manual path active and retain the editable transcript for retry during that review. Release documentation should call out that the morning time and completion are local to each workspace copy.

## Assumptions and later decisions

No blocking product decision is needed to start. This plan assumes 08:00 local time, review by speaking while reading a visible list, carryover suggestions that require approval, and the existing Today planning day. It treats “reprioritise” as changing today's execution order and “move it off” as clearing today's schedule. Synced review completion, automatic spoken readout, and broader suggestion sources can be considered after people try the first flow. Connected voice availability is a verification gate.

## Sources consulted on 2026-12-15

- Spark's original Home guidance describes a calm landing surface and configurable schedule. [Spark Home Screen](https://sparkmailapp.com/how-to-spend-less-time-checking-email-mac)
- Expo SDK 58 and React Native 0.88 documentation inform the root route, foreground refresh, and microphone lifecycle. MDN documents how browsers choose recording formats. [Expo Router SDK 58](https://docs.expo.dev/router/migrate/sdk-57-to-58/) · [React Native 0.88 AppState](https://reactnative.dev/docs/0.88/appstate) · [Expo Audio SDK 58](https://docs.expo.dev/versions/v58.0.0/sdk/audio/) · [MDN MediaRecorder](https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder/mimeType)
- W3C guidance informs non-drag controls, focus-preserving announcements, and target spacing. [Dragging movements](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html) · [Status messages](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html) · [Target size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)
- The GOV.UK Service Manual informs the use of observable acceptance outcomes in each task. [Writing user stories](https://www.gov.uk/service-manual/agile-delivery/writing-user-stories)

## Implementation evidence

### Reordering the day

Home supports dragging either list by the card handle. An empty Today has a
highlighted drop area. A side drop opens a date choice, with the side saved
in the local morning settings. A tap or keyboard activation opens the move
menu. [Chromium tests](../../e2e/web/review-drag.spec.ts) cover mouse and touch
movement, an empty destination, scrolling, cancellation, custom dates, both
edges, Undo and persisted order. The same tests check that the plus and minus
stay aligned, all three queue choices work, and cancelling with a reason
records it in task history. The [writer tests](../../apps/mobile/src/application/mutations.test.ts)
cover a first reorder before opening Today, returned tasks, protection of
running work, timer switching, next position during playback and promotion
of a new reply.

The isolated PR build passed 639 unit tests and all four package type checks.
Native gesture acceptance remains open.

### Suggestions, follow-ups, time reporting and row controls

Home now has one **Suggested for today** list. The [selector](../../packages/core/src/morningSuggestions.ts)
groups replies by task, then offers due follow-ups, unfinished work from the
past seven local dates, captures and saved priorities. Replies and due
follow-ups remain visible outside review. The [product guide](../product.md#home-and-morning-review)
describes the one- and two-week waiting choices, daily budget, completion
training and row controls.

The [two-day journey](../../e2e/web/morning-review.spec.ts) exercises an inbox
capture, four carryover decisions, saved rank order, explicit actual minutes,
an overfull plan and a balanced plan after reload. The phone-width timer case
checks that the report still needs a person to enter a value. The
[writer tests](../../apps/mobile/src/application/mutations.test.ts) exercise
tasks 100 and 101 in one batch, cancellation, concurrent edits and Undo.
The [Worker tool tests](../../apps/worker/src/agent/tools.test.ts) use local
SQLite.

The [morning journeys](../../e2e/web/morning-review.spec.ts) cover the reminder
date, restarting the wait, recording a reply offline and clearing the reminder.
The [overnight journey](../../e2e/web/conversation.spec.ts) uses two simulated
replies to a user-linked message. The [Worker intake tests](../../apps/worker/src/application/intake.test.ts)
exercise the actual thread matcher with local data. The [row tests](../../e2e/web/row-actions.spec.ts)
check hover alignment, keyboard focus and both swipe directions in Chromium.
The [navigation checks](../../e2e/web/workspace-navigation.spec.ts) cover five
equal-width tabs at 320, 390, 430 and 744 pixels. Local verification passed
with 636 tests and 29 targeted Chromium journeys. Both iOS and Android bundles
exported successfully. Deployed sync, real provider and native device
acceptance remain open.

### First delivery

| Task | State | Evidence |
| --- | --- | --- |
| T1 | Route and storage audit verified locally. Connected audio pending. | The implementation keeps voice interpretation on the device. The [interpreter](../../apps/mobile/src/features/home/reviewSpeech.ts) resolves a bounded set of spoken or typed actions against visible task names and has no access to a mutation service. This delivers the review example and the explicit preview without a second model call, new JSON contract, or credentials for interpretation. Phrases outside the supported operations need an edit or the row controls. Dictation still needs the configured Worker and provider. |
| T2 | Implemented and web checked. | [Today](../../apps/mobile/src/features/today/TodayScreen.tsx) uses the committed task projection. Navigation and keyboard Chromium journeys passed, including the logo, legacy Conversation links, and capture. The permanent thread lives at `/chat`. |
| T3 | Implemented and tested locally. | [Clock and preference code](../../apps/mobile/src/application/morningReviewClock.ts) uses the planning date and account-fenced workspace metadata. Focused coverage checks DST, storage, and setting failures. Native foreground behavior remains unverified. |
| T4 | Implemented and tested locally. | [Review mutations](../../apps/mobile/src/application/morningReview.ts) use the serialized writer, with freshness checks, active-task protection, and Undo. Focused coverage exercises approval, removal, and reorder together before day assembly as well as stale rejection. |
| T5 | Implemented with focused checks. | [Speech tests](../../apps/mobile/src/features/home/reviewSpeech.test.ts) cover one multi-action pass and ambiguity. [Dictation](../../apps/mobile/src/features/dictation/index.ts) passes browser MIME type and cleans up temporary recordings. Connected microphone and provider acceptance remain open. |
| T6 | Local checks run. | All three [Home Chromium journeys](../../e2e/web/morning-review.spec.ts) passed. They cover the typed transcript preview, Undo, completion across reload, and the running cutoff at 390px dark and 744px light. The main journey runs at 1280px. Native acceptance remains open. The booted iOS simulator lacks the Yatma app, no Android device is attached, and Maestro is unavailable. |

The repository test suite passed 623 tests and all four package typechecks passed. Boundary and spec checks passed. The feature index checker encountered a stale test reference in the existing account-isolation evidence.

Eleven navigation and keyboard Chromium cases passed. Seventeen of nineteen Conversation cases passed. The two failures were existing Eisenhower cases that use Enter to launch the activity. The heading never opened in those cases. No connected transcription endpoint or provider credentials were available in the verification environment.
