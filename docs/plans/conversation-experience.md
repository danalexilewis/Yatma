---
type: plan
id: plans-conversation-experience
title: "Conversation · from a prompt to a decision"
status: mixed
summary: "Design and delivery ledger for staged Conversation activities and explicit commitment."
tags:
  - yatma
  - conversation
  - activities
---

# Conversation · from a prompt to a decision

Planned 2026-12-15 · Proposed work for [private alpha](private-alpha.md). Conversation only.
The design below is the target. See the execution ledger for implementation and verification.

**Reopened 2026-12-15.** A desktop user reported that the Eisenhower card stays still during a drag. The earlier browser check verified a release and receipt, but did not measure visible movement. See the [drag and visual verification follow-up](conversation-visual-qa.md) for the regression case and screenshot review across activities.

## What should feel different

Someone planning their day should be able to answer three questions at a glance. What am I deciding? What did my last action change? What will I save?

Keep the person in the same conversation. Give them **one place to act**. In chat it is the composer. During an activity it becomes a small confirmation bar. On success the activity shrinks to a record of the decision at the same message, and typing returns. No new screen, second conversation or permanent task panel.

First ship the quieter layout and prove the entire interaction with Eisenhower. Then apply it to rank, card pick, importance and task review. All five activities are in scope. Keep the Today screen, task detail editor, player, review workflow, model prompts, navigation and global theme unchanged. Ordinary replies, notes, capture receipts and deliverables get the spacing pass. Reading them does not start an activity.

## Baseline in the working tree

Inspected on the planning date, including uncommitted changes in chat, layout, persistence, documentation and tests. The spacing and feedback problems are user observations. The following are code findings, pending visual reproduction.

- [Home](../../apps/mobile/src/features/now/NowScreen.tsx) mounts [ChatDetailScreen](../../apps/mobile/src/features/chat/ChatDetailScreen.tsx). The title uses a 20-point inset. [ReviewPanel](../../apps/mobile/src/features/chat/ReviewPanel.tsx) starts at the column edge with 12-point button padding and a 4-point gap. [TaskThread](../../apps/mobile/src/features/chat/TaskThread.tsx) adds 12 more points inside every message. Header instructions, empty state and [ThreadComposer](../../apps/mobile/src/features/chat/ThreadComposer.tsx) repeat command help. The shared [Composer](../../apps/mobile/src/ui/Composer.tsx) aligns children to the bottom and multiline text to the top.
- [PrioritisationCard](../../apps/mobile/src/features/chat/PrioritisationCard.tsx) already has two rows of two lanes and real pairwise comparisons. A wrapping unsorted lane competes with the matrix. Rank uses select-then-place-before. Shared chip styling obscures the difference between moving a task and choosing a winner. Compact sizing reads window width even when the workspace consumes part of it.
- [Session commands](../../apps/mobile/src/application/prioritisationSession.ts) and [core planning](../../packages/core/src/prioritisation.ts) persist changes as they happen. Done freezes a snapshot. A new open can close the last one. [The current contract](../internals/interfaces.md#11-conversation-planning--local-implementation-2026-11-11) and [acceptance scenarios](../specs/chat-prioritisation.spec.md) therefore need explicit revisions for Confirm and Cancel.
- [Local /list](../../apps/mobile/src/application/threadCapture.ts) posts every open backlog task. [List presentation](../../apps/mobile/src/features/chat/backlogList.ts) merges adjacent lists and expands the newest. [TaskListSummary](../../apps/mobile/src/features/chat/TaskListSummary.tsx) counts current completions. That count cannot tell someone what they changed during an earlier session.

## Layout and voice

Use the [existing theme](../../apps/mobile/src/theme/theme.ts) and shared controls. The drawings illustrate the same pane at three moments. The example starts with seven tasks, including two already placed.

```text
CHAT                                 ACTIVITY
Plan with Yatma           Wrap up    Plan with Yatma
Needs review · 3     Plan today
                                     Eisenhower               3 changed
Yatma                                Drag a task or tap a quadrant.
Which deadlines can move?
                                       ‹    Send revised quote     ›
  Order paper · Studio                      1 of 2 left
  Send revised quote · Studio
                                                   Urgent       Not urgent
                                     Important    ┌────────────┬────────────┐
                                                  │ Do       2 │ Schedule 2 │
                                                  │ ▤ Call Sam │ ▤ Walk     │
                                     Less         ├────────────┼────────────┤
                                     important    │ Delegate 1 │ Eliminate 0│
                                                  │ ▤ Print    │            │
                                                  └────────────┴────────────┘
                                     5 placed · 2 left
[ What matters today?     Mic  ↑ ]         [ × ]  [ Confirm changes ]

AFTER CONFIRM
▸ Eisenhower · 3 reprioritised · 2 left unsorted
[ What matters today?     Mic  ↑ ]
```

- **One left edge.** Centre one column, maximum 760 points, within the available pane. Apply `theme.space.screenX` once. Align the first visible letter of the title, Needs review, speaker labels and reply text, and the outer composer edge. Remove the general message inset. Give task rows, note bodies and activity content one intentional 8-point inset. Keep the user's own reply offset distinct. Align Plan today on the same baseline as Needs review, with 16 points between labels and at least 48-point hit areas. Wrap whole actions back to the same edge. Use 8 within groups, 16 between related blocks and 24 between turns. Collapse secondary header actions while deciding.
- **One invitation.** Remove the header manual and duplicate empty-state tutorial. Rotate one short local placeholder, e.g. “What matters today?”, “Where shall we start?” or “What can wait?” Index by the planning calendar date using [localPlanningDay](../../apps/mobile/src/application/dailyStack.ts), stable across reloads and distinct on consecutive days. Refresh on foreground and local day change without touching a draft. Keep “Message Yatma” as the accessible name and command help in the slash menu.
- **Check the actual text.** Centre the empty placeholder and first typed line vertically against the mic and send controls, both left-aligned at the same inset. Use symmetric vertical space around the measured line. Grow multiline input from the top up to the current cap, then scroll. Scope changes to the Conversation variant and regression-check other composer uses.
- **Emphasis follows the decision.** Retain the system type scale, 30 bold for the page title, 16 semibold for the decision or task, 16 regular for conversation, 12 for secondary counts. Use `canvas`, `ink` and `muted` for the thread, `wash` for a movable object, `pineSoft` for its destination and `pine` for focus and the primary action. Use the theme's foreground pair for filled buttons. Keep quadrant names readable in ink. Reserve quadrant hues for small markers. Remove nested frames and coloured panels around notes, results and action rows. A border or check plus text must carry selection in every accent.

## Enter, decide, return

| Moment | Visible behaviour and invariant |
| --- | --- |
| Enter | Submitting a supported command starts one activity. Selecting a suggestion still inserts it. Respect method approval first. Wait for a committed open message or a valid local task selection. A failed open keeps the command editable. For an agent-opened method, retain Stop through streaming and activate after the turn settles. |
| Focus | Bring the active message into view once. Dismiss the keyboard. Over about 180 ms contract the composer and fade away its background, leaving a centred **×** and **Finish** or **Confirm changes** on the canvas. See [V01a and V01b](conversation-visual-qa.md#first-delivery--desktop-eisenhower). Keep the bottom inset and reserve the final bar height. Move focus to the activity heading. Use [reduced motion](../../apps/mobile/src/ui/useReducedMotion.ts) to swap instantly. Remove the input from focus and accessibility order. |
| Decide | Conversation history stays readable. Block new sends at dispatch as well as in the UI, including follow-ups, Plan today, dictation auto-send, keyboard shortcuts and a second slash command. Defer incoming draft prefills. Keep an unrelated unsent draft. Make conflicting edits in surrounding widgets unavailable. Never use the streaming busy flag to represent an activity. |
| Confirm | Show the net effect before saving. Allow partial sorting, name what remains and leave untouched tasks alone. Use **Finish** for a clean session and record “No changes”. While saving, accept only one submission. Replace the module with one collapsed summary after durable success. Reveal a read-only snapshot on expansion. Announce the result and restore the composer and caret without forcing the touch keyboard open. |
| Cancel | ×, Escape or Back opens “Discard this activity?” with **Keep editing** focused and **Discard changes** explicit. Escape in the dialog keeps editing. Discard removes the draft and restores chat. A previously posted open message becomes a quiet “Activity cancelled” line. A local-only activity vanishes. Neither produces a success receipt or changes a task. |
| Failure | Preserve the draft and focus on a recoverable save error. Offer Retry and Cancel. On stale tasks or remote closure explain which decision is affected and offer review against current state or discard. Never silently overwrite a later edit or strand the user behind an inactive bar. |

Follow [WAI dialog focus guidance](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/) for the discard prompt. Keep the activity itself inline. Announce moves, errors and totals without moving focus on each change, following [WCAG status messages](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html).

## Give each activity its own gesture and result

| Command | Primary interaction and immediate feedback | Collapsed example |
| --- | --- | --- |
| `/eisenhower` | One current task above four stable drop targets. See below. | Eisenhower · 3 reprioritised · 2 left unsorted |
| `/rank` | A numbered order with a grip on each task. Lift the row, open an insertion gap, scroll at the edge, then renumber in place. Keep the moved task visible, show “Walk moved from 5 to 2” and offer Undo. Provide Move up, Move down and Move to position. | Ranked 7 tasks · First up, Send revised quote |
| `/cards` | “Which matters more?” Two equal, generous tap targets with cover, title and project. Use side by side when legible and stack as two distinct cards on narrow panes. Mark the winner with a check and title before advancing. Show ranked count and Undo last pick. Explain ×2 as jumping to the edge of the remaining range. Show the resulting order when finished. | Card pick · 5 of 7 ranked |
| `/importance` | One task with four labelled choices, High, Medium, Low, None. Mark its current value, update totals, advance and allow correction. Keep None distinct from skipping. | Importance · 4 changed · 2 now High |
| `/list` and proposed `/list today` | Show “Open backlog” or “Today” and the item count. Stage title edits and completion or reopening inline. Keep rows in place, distinguish pending edits and show net counts. Use a draft editor inside the activity, since the usual detail sheet can save independently. | Today · 2 completed · 1 renamed |

**Eisenhower geometry.** Use the [existing quadrant meanings](../../packages/core/src/matrix.ts). Put urgency across the top and importance down the side. Target a 4:3 board with four equal 4:3 cells, excluding axis labels. Keep the 2×2 relationship at every width. Shorten labels or let cells grow for large type. Use the measured space above the dock. Compact panes retain a viewport-height minimum with one vertical thread scroll. Wide panes use natural height. Avoid a nested scrolling board.

**Placement.** Show one unsorted card with previous and next controls, a glimpse of its neighbours and a position. A horizontal swipe browses. A grip starts a drag. Highlight the target under the card. Tapping a quadrant places the current card too. An invalid drop returns it unchanged. Successful placement settles the cover onto the stack and advances the queue. Always expose a non-drag path, including browsing, moving again and undoing, per [WCAG dragging movements](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html).

**Accounting.** Seed existing placements. Show at most two offset cover edges and one title per stack, with a count in the top right. A separately labelled count opens the stack to inspect or reassign a task. Below the board show placed and remaining counts. Above it count distinct tasks whose final quadrant differs from baseline. Moving a task twice counts once, moving it back counts zero. Four occupancies plus unsorted must equal the session size. At zero remaining keep the board available for review. No automatic save.

**Edge cases.** Empty selections explain why and return to chat without creating a dead activity. Fewer than two candidates cannot start a comparison or reorder. A partial card ranking saves only completed insertions. Explain any unfinished comparison before finishing. Distinguish duplicate titles with project or short ID. Long titles must be fully accessible.

## Interfaces and save semantics

These are proposed changes to existing boundaries. Keep the Expo components functional, shared domain rules in Effect-only core and persistence behind the mobile application layer.

1. **Screen to thread and dock.** A proposed `useConversationActivity` in [chat](../../apps/mobile/src/features/chat/) owns the active account generation, personal thread, message ID, method or list scope, baseline, draft and phase. [ChatDetailScreen](../../apps/mobile/src/features/chat/ChatDetailScreen.tsx) drives both the bar and the row from that identity. Rows emit named intents such as place, move, pick, edit and undo. Keep state above virtualised rows. Discover validated system opens from the full committed personal thread, independent of the visible page. Never lock chat on quoted fences, model text, malformed input, a mere approval request or an ordinary list of references. Keep `/search`, `/create-skill` and mentions on their [existing paths](../../apps/mobile/src/features/chat/composerInput.ts).
2. **Draft to durable changes.** Stage edits locally. Immediate writes followed by compensating Undo could overwrite another device's edits or stop a running timer before the person confirms. Reuse the pure comparison, position and snapshot rules in [prioritisation.ts](../../packages/core/src/prioritisation.ts). Extend the [serialized writer](../../apps/mobile/src/application/mutations.ts) via [the store](../../apps/mobile/src/state/atoms.ts) with a focused finish operation like its existing undo path. Inside the lock recheck account, open identity, approval, touched fields and order anchors. Plan the net task commands with [planBatch](../../packages/core/src/batch.ts), form the receipt from the projected final snapshot, then commit commands and same-ID system message together using the same planning context. Keep terminal task effects in that batch. Return committed state or a typed failure. A stable finish identity plus a committed-result check must prevent duplicate effects after an uncertain write. No new service or RPC.
3. **History to renderer.** Retain the existing open and closed `prioritise` format, including covers and legacy count-only receipts. Activity cancellation can replace an open message with ordinary system text. Never reverse placements saved by an older client. On resuming a legacy open, clearly mark prior saved work and baseline new draft edits against current state. Preserve the original baseline for the full historical result. [Folding](../../packages/core/src/fold.ts) replaces the same ID but sorts by new timestamp. Anchor the replacement by ID even if it moves, without changing global ordering.
4. **Task review to history.** Keep `/list` offline and complete. Add `/list today` to the parser and suggestions using the same planning day and task-backed entries as [Today](../../apps/mobile/src/features/today/TodayScreen.tsx), in day order. Do not assemble or schedule work on read. Freeze membership and date on entry. Use a local activity row until Confirm, then post a readable system summary with a validated, versioned task-review snapshot of scope, net counts and changed items. Keep zero-change results compact. Give it a dedicated row in [messageParts](../../apps/mobile/src/features/chat/messageParts.ts) outside legacy merging. Preserve old live lists, assistant references and [shared status updates](../../apps/mobile/src/application/taskInteractions.ts) outside activities. Historical results stay frozen after later edits.
5. **Recovery.** Checkpoint the active draft locally per account and message, separate from synced task events. Restore only against a matching session, including across navigation or reload. Discard invalid checkpoints safely and clear completed ones after commit. If another client closes or supersedes the session, prevent stale submission and explain recovery. Keep the existing [Worker opener](../../apps/worker/src/agent/tools.ts) compatible. Prevent second local opens before they reach automatic closure. Prove mixed-client behaviour before changing shared message formats.

## Delivery checklist

IDs are local to this plan. The ledger records partial and platform-specific evidence. Follow the [feature verification guide](../development/feature-verification.md) and keep [feature evidence](../feature-index.md) separate from design targets.

### First delivery · quiet chat and one complete activity

- [ ] **T01 · Baseline and compatibility, no prerequisites.** Capture current Conversation at 390, 744, 768 and wide split-pane widths. Reproduce the placeholder offset, action alignment and first move in each method. Add fixtures for a legacy partially saved comparison, closed snapshot, adjacent lists, remote replacement and an oversized backlog. Test the 200-item priority schema limit before opening. Specify a visible smaller-selection path above the limit, never silently truncate or cap `/list`. Check local draft storage, cleanup on sign-out and legacy rendering with a sample receipt. Record current versus proposed expectations for [CP-02/03/04/07/08/09](../specs/chat-prioritisation.spec.md) and [widget scenarios](../specs/thread-task-widgets.spec.md).
- [ ] **T02 · Conversation layout, after T01.** Adjust ChatDetailScreen, ReviewPanel, TaskThread, ThreadComposer and the shared Composer variant. Verify the common text edge within one logical pixel, centred first line, multiline growth, wrapping and command discovery. Test adjacent planning dates, year rollover, resume and an existing draft. Compare before and after captures with the same data.
- [ ] **T03 · Safe finish, after T01.** Implement the draft, checkpoint, conflict and atomic finish boundaries above for Eisenhower. Add core, writer and database tests. Prove zero task events before Confirm or after discard, one receipt after double submit, no false result on SQLite failure, safe retry, recovery after restart and isolation on account switch. Round-trip old receipts and test two writers touching the same task.
- [ ] **T04 · Shared activity lifecycle, after T02 and T03.** Wire the screen, timeline, dock and discard dialog to Eisenhower. Test slash, approval and agent entry, Stop, focus return, keyboard and dictation races, paging away and back, and a newer remote session. Confirm the input cannot be reached or submitted while deciding and returns on either successful exit.
- [ ] **T05 · Matrix and receipt, after T04.** Replace the unsorted lane and expanding cells in PrioritisationCard. Measure the workspace pane before the 760-point content cap in [layout logic](../../apps/mobile/src/features/chat/prioritisationLayout.ts). Verify drag, tap, keyboard, stack inspection, reassign, undo, partial finish and a fully sorted board. Reload and rename a task. The compact result and expanded snapshot must still agree with the saved decision.
- [ ] **T06 · First release check, after T05.** Update the existing Eisenhower web journey from Done to Confirm and add a discard journey. Run the checks below for the matrix and ordinary chat. Revise the affected acceptance scenarios, [product guide](../product.md) and [interfaces](../internals/interfaces.md) with the actual shipped semantics. Keep remaining methods on their existing path until each has the complete save and cancel behaviour.

### Complete the Conversation pass

- [ ] **T07 · Rank and card pick, after T06.** Give each a dedicated board using the same dock and finish operation. Reuse the project's [native](../../apps/mobile/src/features/today/TodayList.tsx) and [web](../../apps/mobile/src/features/today/TodayList.web.tsx) ordering experience where suitable. Verify first-to-last and reverse moves, subset order without changing unrelated tasks, both winners, ×2, undo, interrupted comparisons, final order and reload. No project reassignment or Today reorder.
- [ ] **T08 · Importance, after T06.** Replace repeated lanes with the four explicit choices. Verify clearing a value, skipping, correcting, zero net changes and a frozen distribution after reload.
- [ ] **T09 · Task review, after T06.** Implement both scopes, draft title/status edits, receipt parsing and timeline exclusions. Move the existing live-copy test to an ordinary reply fixture and cover the new list flow separately. Test more than 200 backlog tasks, midnight rollover, empty Today, duplicate references, mixed edits, cancelled completion of a running task and confirmed completion stopping it once. Confirm all ordinary live copies agree after save and the summary survives later reopening.
- [ ] **T10 · Cross-method acceptance, after T07–T09.** Update [local journeys](../../e2e/web/local.spec.ts) and [keyboard journeys](../../e2e/web/keyboard-focus.spec.ts) for Confirm. Preserve separate coverage for historical live lists and approval. Reconcile specs, guide, interfaces and feature index. Run the full matrix below and record platform, viewport, result and remaining gaps for each journey.

## Risks and verification

Qualitative estimates before implementation.

| Risk | Likelihood | Impact | Mitigation and task | Remaining concern |
| --- | --- | --- | --- | --- |
| An immediate checkbox or detail save escapes Cancel and stops work | High, current handlers write through | High, incorrect time and task history | Isolate draft actions and test terminal effects in T03/T09 | Older clients still commit directly |
| Concurrent edits or a repeated finish replace a newer decision | Medium, offline sync and retries | High, lost changes or misleading receipt | Revalidate under the writer lock and test stale recovery in T03/T04 | Independent offline writers can still diverge before sync |
| A large selection fails decoding or a receipt merges into a live list | Medium, current limits and heuristics | High, hidden work or wrong history | Boundary fixtures and explicit receipt recognition in T01/T09 | Measure real snapshot sizes on device |
| Gesture handling steals thread scroll or clips a target | High on small or split panes | Medium, difficult placement | Use a grip, tap alternative and device checks in T05/T07 | Platform gesture differences |
| A hidden composer still sends or never returns | Medium, multiple submit paths | High, unintended turn or blocked conversation | Guard dispatch and exercise every exit in T04/T10 | Native keyboard and voice timing need device proof |

**Evidence for T06 and T10.** Run focused core, mobile application, component and layout tests via `pnpm test`, then `pnpm --filter @yatma/mobile typecheck`, `pnpm typecheck`, `pnpm check:boundaries`, `pnpm check:specs`, `pnpm check:features` and `pnpm test:web` from the [workspace scripts](../../package.json). Inspect screenshots and interaction recordings at 390, 744, 768, 769 and desktop widths including a narrow pane in a wide window. Test light and dark, alternate accent, large text, reduced motion, touch, pointer, keyboard and screen reader. Require visible focus, 48-point targets, 4.5:1 normal text contrast and 3:1 large text and control contrast. Repeat entry, correction, confirm, cancel and restart on iPad, iPhone and Android. Keep connected agent and cross-device evidence separate from local browser and native evidence.

**Recovery.** Roll out per method. If one regresses, revert that entry path while retaining receipt readers. Resolve existing drafts through resume or explicit discard before allowing immediate-write controls. Never delete journal history to roll back a presentation change.

**Assumptions.** No product decision blocks starting. The 4:3 target describes the board and its four equal cells. The daily prompt is the composer placeholder. `/list today` is proposed to preserve the existing backlog command. Edits are provisional until Confirm. Cross-device draft continuation and richer task fields can wait. Validate local checkpoint storage and legacy client rendering in T01/T03 before shipping.

**External guidance.** Accessed 2026-12-15. The linked W3C guidance informs non-drag operation, status announcements and dialog focus. [GOV.UK user stories](https://www.gov.uk/service-manual/agile-delivery/writing-user-stories) informs the split into independently observable outcomes. Geometry, copy, motion timings and save semantics are design recommendations for Yatma.

## Execution ledger

Updated 2026-12-15. Three Luna agents handed off persistence, boards and task review. The coordinator integrated the screen, composer, thread, local checkpoints, browser gestures and verification. The table records local evidence. The original checklist retains the broader acceptance criteria.

| Work | State | Evidence and remaining scope |
| --- | --- | --- |
| T01 | Partial | Inspected existing layout, writer and contracts. Added a guard for priority selections over 200 and a 205-task review fixture. Original screenshots and mixed-version device reproduction are outstanding. |
| T02 | Implemented, web checked | Shared gutter, shorter daily prompt, composer and review actions. Playwright measured alignment at 390, 744, 768, 769 and 1280. Daily calendar rollover covered by unit test. |
| T03 | Implemented, locally checked | [Writer](../../apps/mobile/src/application/mutations.ts) and [draft](../../apps/mobile/src/features/chat/useConversationActivity.ts) use a serialized finish and account-specific SQLite metadata. Verified duplicate submission, failed commit, concurrent field change, discard and browser restart. Draft persistence is local to the device. |
| T04–T06 | Implemented, web checked | The active module occupies the thread footer while its original row is suppressed. The saved message reuses the original identity. Browser journeys cover matrix drag, tap, discard, approval, confirmation and reload. |
| T07–T08 | Implemented, web checked | Rank grip, position entry, up/down, pairwise choices and importance controls. Browser checks cover drag, Undo and compact completion. Long-distance edge scrolling and native gestures still need device checks. |
| T09 | Implemented, locally checked | [Review panel](../../apps/mobile/src/features/chat/TaskReviewPanel.tsx), day selection, complete backlog, draft edits and frozen changed-item receipts. Browser checks cover reload, discard and completion across views. Today selection has unit evidence. |
| T10 | Partial | Updated specs, product and interface notes. Native, connected agent, cross-device conflict, screen reader, large text and full appearance acceptance remain outstanding. |

Node 24.24.0 and pnpm 11.10.0. `pnpm test` passed 568 tests in 108 files. `pnpm typecheck`, `pnpm --filter @yatma/mobile typecheck`, `pnpm check:boundaries`, `pnpm check:specs`, `pnpm check:features` and `git diff --check` passed. `pnpm test:web` passed 38 journeys. After adding rank edge scrolling, the mobile typecheck and `pnpm test:web e2e/web/conversation.spec.ts` passed again, including both drag journeys.

The booted iPhone simulator had Expo Go but no com.yatma.app development build. No Android device was attached and Maestro was unavailable. The [native guide](../../e2e/native/README.md) describes the required development build and harness. No deployment or live provider checks were performed.
