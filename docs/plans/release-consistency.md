---
type: plan
id: plans-release-consistency
title: "First release · UI consistency pass"
status: mixed
summary: "Plan single-column mobile lists, roomier description editors and unobstructed planning controls from the release storyboards."
tags:
  - yatma
  - release
  - visual-qa
  - accessibility
---

# First release · UI consistency pass

Planned 2026-12-15 · Implementation in review · Follow-up to the [private-alpha plan](private-alpha.md).

**Prioritise readable titles and descriptions.** On a phone, people should be able to read an item, edit its description and reach its actions without scrolling sideways. Use one column of cards for dense lists. Keep the existing desktop rows. Fix overlapping controls and detached menus in the same pass. Preserve navigation, theme and data behaviour.

## What the images tell us

The [local gallery](../../artifacts/release-review/index.html) contains 552 synthetic Chromium captures from `3b4470f` plus working changes. It covers 18 non-redirect screens, all ten web Settings sections, 11 common viewport sizes and selected boundary checks. The seven sheets are comparisons. Some views were resized after opening. A crop alone cannot establish that an action is unreachable.

The PNGs and manifests live locally under `artifacts/release-review/` and are absent from a clean checkout. The observations and replay steps below stand on their own. Priorities and proposed layouts are design judgments.

| Evidence | Pattern to keep | Change to make |
| --- | --- | --- |
| [01 · Tasks](../../artifacts/release-review/01-tasks.png), frames 1–6 | Projects gives the draft a dedicated row. | The new-task field measures 17, 57 and 87 px at 320, 360 and 390 px respectively. Both catalogues split “Welcome” inside the word at 320. Give the title the widest line. |
| [Task detail at 320](../../artifacts/release-review/frames/detail-320.png) and [390](../../artifacts/release-review/frames/detail-390.png) | The sheet already scrolls vertically. | At 320 × 568 the description editor starts below the visible area. At 390 the empty field is 310 × 112 px. The user reports cramped editing. Filled fields and the software keyboard need a separate check. |
| [02 · Conversation](../../artifacts/release-review/02-conversation.png), frames 1–6 | Card pick stacks below 460 px and pairs choices at 460. | At 320 × 568, Jump to latest overlaps Rank and Card pick. The [Importance](../../artifacts/release-review/frames/importance-320.png) and [matrix](../../artifacts/release-review/frames/matrix-320.png) originals show the same overlay. Review work exposes only “Di” of Dismissed. |
| [03 · Gmail](../../artifacts/release-review/03-recovery.png), frames 1–4 | Settings uses themed text and a distinct sign-in action. | The old callback uses black on `#141a1b` and a 17 px high Finish action. This capture says nothing about denial in the current popup. |
| [04 · Navigation](../../artifacts/release-review/04-navigation.png) and [07 · Settings](../../artifacts/release-review/07-settings.png) | Four tabs through 768 px, then drawer, dock or tall popover. Settings adapts to available space. | A menu opened narrow can land over the sidebar when widened. In reverse, its left edge stays behind when the sidebar disappears. |
| [05 · Today and Focus](../../artifacts/release-review/05-planning.png), frames 1–6 | Review moves minutes under the title below 540 px. Focus keeps Play prominent at both sizes. | Borrow the second line for task codes. Today has three rows of actions at 320 px, which pushes the stack down. |
| [06 · Projects and people](../../artifacts/release-review/06-projects.png), frames 1–6 | Contact detail shows its parent project and the next action together. | Overview and Handbook truncate at 320 px. A directly loaded handbook page repeats “Page” without identifying the project. |

## Mobile layout decision

- **List items.** Start below 540 logical pixels of available list width, borrowing the review threshold. Measure at the list level and respond to width changes without remounting the editor. Keep a single vertical list, stable IDs and variable item heights. In each card, let the title wrap, put context and status underneath, then group actions in a separate footer. Use existing theme spacing, surface, border and radius. Keep simple one-column lists lightweight.
- **Scrolling.** Cards avoid competing with [swipe actions](../../apps/mobile/src/ui/ActionRow.tsx). Reserve horizontal scrolling for content that genuinely needs side-by-side comparison. Confine it to that region, give a visible cue and a keyboard path, and keep the page itself vertical. No ordinary list needs that exception today. Test [reflow at 320 CSS px](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html).
- **Descriptions.** Use full-width, top-aligned fields with wrapping at normal body size. Allow at least four visible lines plus padding, growing to eight before internal scrolling. Keep the active line visible above the keyboard and the next field reachable. The four-to-eight-line range and 540 px cutoff are proposed starting points. Verify them with larger text.

## First delivery

- [ ] **T1 · Capture the baseline** (none). Record revision, local changes, theme, pointer and viewport. Open directly at 320 × 568 and 390 × 844, then resize. Use seeded tasks, a long project name, a multi-paragraph description and an unbroken URL. Wait for fonts. Save field bounds, action overlaps and menu positions. Distinguish an offscreen field from a clipped one. In [project-mail.spec.ts](../../e2e/web/project-mail.spec.ts) simulate popup cancellation in both themes before deciding whether current Gmail needs a fix.
- [ ] **T2 · Start with the shared task catalogue** (T1). In [TasksScreen](../../apps/mobile/src/features/tasks/TasksScreen.tsx) and [TaskCatalogRow](../../apps/mobile/src/features/tasks/TaskCatalogRow.tsx), use one card per task in global and project lists. Follow [ReviewPlanning](../../apps/mobile/src/features/home/ReviewPlanning.tsx) and pass the copy link through the existing ActionRow footer beside overflow. Keep selection and completion independent. Apply the same reading order to completed, cancelled and deleted rows, which bypass ActionRow. Give the draft its own full-width field, omit skeletons and put Create and Cancel below.
  - At 320, 360 and 390 px, “Check the delivery date” fits the draft at default type and “Welcome” stays whole. In [local](../../e2e/web/local.spec.ts) and [row actions](../../e2e/web/row-actions.spec.ts), create two tasks consecutively, cancel a third, reload and check names and membership. Verify copy, select, complete and schedule independently. Resize mid-draft across 539/540. Check desktop hover stability.
- [ ] **T2a · Expand description editors** (T1). In [TaskSheet](../../apps/mobile/src/features/task/TaskSheet.tsx), move Description ahead of cover and image settings. Reduce the [web overlay](../../apps/mobile/app/task/%5Bid%5D.tsx) side inset on phones so only one normal content gutter remains. Apply the multiline treatment to [project purpose](../../apps/mobile/src/features/project/ProjectOverviewScreen.tsx) and the currently single-line [skill description](../../apps/mobile/src/features/settings/SkillsSettingsPanel.tsx). Preserve counters, limits and save triggers.
  - Extend the existing “descriptions, checklist and priority survive reopening” journey and [Skills tests](../../apps/mobile/src/features/settings/SkillsSettingsPanel.test.ts). At 320 and 390, show empty, focused and filled fields, edit the last line, rotate, save and reopen. Confirm no hidden caret, clipped text, horizontal panning or lost edits. Use ten lines for tasks and projects and a wrapping 120-character skill description.
- [ ] **T2b · Apply the card pattern to other dense lists** (T2). Stack secondary controls in [Today](../../apps/mobile/src/features/today/TodayEntryRow.tsx), [Rank](../../apps/mobile/src/features/chat/PrioritisationBoards.tsx) and [Projects](../../apps/mobile/src/features/projects/ProjectsScreen.tsx). Keep the drag grip distinct. Check [Contacts and Waiting for](../../apps/mobile/src/features/contacts/ContactsScreen.tsx), Handbook, review cards and receipts with long labels. Retain existing single-column layouts where they already fit. At 320/390 verify the title, metadata and actions fit without sideways scrolling. Reorder unequal-height items, verify exact order, and confirm swiping or pressing a secondary action never opens the item.
- [ ] **T3 · Clear the active board** (T1). In [TaskThread](../../apps/mobile/src/features/chat/TaskThread.tsx), suppress the floating thread shortcut while an activity owns the pane. Keep the existing thread scroller, action dock and normal history behaviour. In [conversation.spec.ts](../../e2e/web/conversation.spec.ts), open `/rank`, `/cards`, `/importance` and `/eisenhower` at 320 × 568. Scroll the last enabled choice into view and activate it without a forced click. Verify the intended task changes, then discard or confirm. Check that scrolling up in ordinary chat still exposes Jump to latest and that it returns to the newest message. Compare Card pick at 459/460 and the board at 768/769. Leave drag mechanics to [Conversation visual QA](conversation-visual-qa.md).
- [ ] **T4 · Dismiss stale menus** (T1). [ChoiceMenu](../../apps/mobile/src/ui/ChoiceMenu.tsx) measures the trigger at open. Dismiss on window resize or a layout change that moves the trigger. Keep its last anchor through the closing animation. This avoids continuous position tracking. Extend the [close-animation test](../../apps/mobile/src/ui/ChoiceMenu.test.ts) and [workspace journey](../../e2e/web/workspace-navigation.spec.ts). Open task status at 390 then widen to 1280. Open at 1280 then narrow to 999. Cross 699/700 and 999/1000 in both directions. Confirm the selection stays unchanged, focus returns to the surviving trigger and the reopened menu lines up. Check the [Settings picker](../../e2e/web/settings.spec.ts) across 679/680 when its trigger disappears.
- [ ] **T5 · Verify current Gmail recovery** (T1). [Web sign-in](../../apps/mobile/src/application/gmailAuth.web.ts) uses a popup. [GmailControls](../../apps/mobile/src/features/gmail/GmailControls.tsx) already renders an alert and retry. If T1 exposes a defect, fix that presentation only. Assert readable denial, retry and successful simulated connection from Settings and project Context at 390 and 1280 in light and dark. Check ordinary text against its actual background at [4.5:1](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) or better. Keep credentials and mailbox content out of images.
- [ ] **T6 · Review and deliver** (T2, T2a, T2b, T3, T4, T5). Pair each original failure with the same corrected state. Include a phone card beside a wide row and a filled description with the keyboard open on device. Record any exceptions. Update the affected rows in the [feature index](../feature-index.md) and reconcile the five-tab wording in [Product](../product.md#daily-stack-and-player) with the four visible tabs. Keep implementation tasks open until their checks pass.

## Implementation evidence · 2026-12-15

The [320 px comparison](../../artifacts/consistency-review/index.html) pairs the earlier audit with synthetic Chromium captures. The new captures use a separate seeded workspace, so scheduling metadata can differ. Open the annotated [task](../../artifacts/consistency-review/tasks.png), [project](../../artifacts/consistency-review/projects.png) and [Today](../../artifacts/consistency-review/today.png) sheets locally. Recreate the journeys with `pnpm storyboard local.spec.ts workspace-navigation.spec.ts`. No provider credentials are required.

| Item | Implementation and verified evidence | Open checks |
| --- | --- | --- |
| T1 | Used the existing gallery for visual baselines. Added synthetic long-text and cancellation journeys. | No second pre-change capture of filled editors or provider cancellation. |
| T2 | Task and project catalogues use cards below 540 px. The draft stayed focused across 320, 360, 390, 539 and 540 px. Two creates, cancellation, desktop hover and touch swipes passed. | Inject a failed create during resize. |
| T2a | Shared four-to-eight-line editor. The task field measures 280 px wide at 320. A fast reload sometimes preceded the blur write. The editor now reports saving, success or failure. Three repeated Chromium runs saved and reopened long notes and project purpose. The skill test checks a multiline 120-character field and counter. | Reload before save confirmation can interrupt the write. Check native keyboard, font scaling and last-line scrolling. |
| T2b | Today, Rank and Projects place actions below narrow titles. Verified long project name, touch playback, swipe, tablet navigation and Rank reorder with Undo. | Physical gestures and unequal-height reorder across every list. |
| T3 | Jump to latest is suppressed during activities. Rank, Card pick, Importance and Eisenhower made real selections at 320 × 568 and verified saved results. | Repeat ordinary long-history navigation and adjacent board breakpoints. |
| T4 | Menus dismiss on viewport change and retain their closing geometry. Browser tests cover focus and selection across 699/700, 999/1000, tall 1080 and Settings 679/680. | Native focus after rotation. |
| T5 | Simulated cancellation, alert contrast and successful retry passed in Settings at 390 and 1280 in both schemes. Project Context recovered and imported matching mail at 390. No live Gmail UI change. | Project Context theme matrix and real consent. |
| T6 | Inspected the three sheets and corrected the tab count. Static checks and 691 unit tests passed. | Device evidence and optional T7–T9 remain separate. |

The 2026-12-16 design pass puts completion beside the task title and moves bulk selection, the copy link and overflow to the lower row. Card pick shows two full-width choices in narrow panes and two side-by-side choices in wide panes. Each records one preference. The browser journey verifies that both choices fit at 320 × 568 through 1280 × 900 before and after a pick.

## Interfaces to preserve

| Consumer and provider | Existing contract and constraint |
| --- | --- |
| Tasks and project tasks → [app store](../../apps/mobile/src/state/atoms.ts) | A trimmed title and optional project ID produce a task ID. A failed save retains the draft. Preserve focus for repeat entry and [permanent-ID copy links](../../apps/mobile/src/features/task/TaskLinkButton.tsx). T2. |
| Editors → [local commands](../../apps/mobile/src/application/mutations.ts) | Task description maps to `notes` on blur. Project purpose and skill description use explicit saves to `description` with 2,000 and 120 character limits respectively. Resizing must neither commit nor reset a draft. T2a. |
| Catalogue → [ActionRow](../../apps/mobile/src/ui/ActionRow.tsx) | Children, trailing content or footer and named swipe actions determine placement. Swiping reveals choices. Only an explicit action changes the task. Retain the desktop keyboard and hover path. T2. |
| [Conversation activity](../../apps/mobile/src/features/chat/useConversationActivity.ts) → thread and dock | Active draft and timeline position determine which controls appear. Changes stay staged until confirmation. Preserve Undo, discard, older-message position and return to the composer. T3. |
| Task toolbar and [SettingsLayout](../../apps/mobile/src/features/settings/SettingsLayout.tsx) → ChoiceMenu | Groups carry labels, selection and callbacks. Dismissal invokes no option. Preserve section URLs and drafts when the picker becomes a sidebar. T4. |

No new facade, package, API, persisted schema or migration is needed. Keep [workspace navigation thresholds](../../apps/mobile/src/ui/workspaceLayout.ts) separate from pointer capability and panel width.

## Optional follow-up

- [ ] **T7 · Recover old Gmail links** (T5). The [Gmail guide](../development/gmail.md#historical-worker-integration) and [Worker](../../apps/worker/src/worker.ts) identify the hosted importer as retired. Keep [the route](../../apps/mobile/app/gmail-callback.tsx) reachable for old links. Offer a themed explanation and a 44 px high action to `/settings?section=gmail`. Verify missing, denied and synthetic stale links never forward query values or call the retired endpoint. Check contrast and [target size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) in both themes. Correct the historical connection instructions in Product alongside the change.
- [ ] **T8 · Make location explicit** (T4). Use a compact picker where full labels cannot fit in [project navigation](../../apps/mobile/app/project/%5Bid%5D/_layout.tsx) or [Review work](../../apps/mobile/src/features/chat/ReviewPanel.tsx). Keep the two-option Contacts control. At 320 and 390 verify all four routes and five filters by name. In [PageScreen](../../apps/mobile/src/features/page/PageScreen.tsx), show the parent project when available and provide a route back for direct links. Check entry from Handbook, fresh links and pages without projects.
- [ ] **T9 · Align secondary actions and wide forms** (T6). Compare [Today](../../apps/mobile/src/features/today/TodayScreen.tsx) at 320/390 with Templates and Insert break under More options. Keep both actions discoverable and verify the resulting stack. At 1280 align the [Routines heading](../../artifacts/release-review/frames/routines-1280.png) with its form and constrain the [Capture composer](../../artifacts/release-review/frames/capture-1280.png) to the existing Conversation column. Preserve full-width list views. Check phone insets and keyboard access before adopting either change.

## Risks and verification

Qualitative judgments for the proposed changes.

| Risk | Likelihood | Impact | Mitigation and task | Remaining concern |
| --- | --- | --- | --- | --- |
| Row reflow remounts the editor and loses unsaved text | Medium, shared list footer | High, lost input | T2 and T2a resize mid-draft and inject a failed save. Check value and focus. | Native keyboard resizing |
| Taller cards shift drag targets or interfere with swipes | Medium, variable heights | High, wrong item moves | T2b test long titles, touch actions, keyboard moves and order after dropping | Device gesture conflicts |
| Removing the shortcut strands readers in history | Medium, shared scroll state | High, missed replies | T3 test normal history before and after an activity, including a new reply | Very long threads |
| Resize closes a picker as focus moves | Medium, trigger can unmount | Medium, lost keyboard position | T4 check focus moves to the selected Settings tab when the trigger disappears | Platform focus timing |
| A legacy screenshot misdirects work on live sign-in | Low, separate paths identified | High, broken connection | T1 and T5 isolate popup tests. T7 covers old links separately. | Real provider consent |

For T6, run `pnpm check:web`, `pnpm typecheck`, `pnpm test` and `pnpm check:features`. Run the affected specs with `pnpm test:web`. Add or update `@storyboard` journeys for changed multi-step interactions and run `pnpm storyboard`. Follow the [verification guide](../development/feature-verification.md#annotated-e2e-storyboards). Inspect full frames and crops, label resize evidence separately from recorded clicks and embed the synthetic sheets in the PR. Include one 1080 × 1920 popover check, a touch-emulated tablet and a larger-text phone check. Track physical iOS and Android keyboard, swipe and focus checks separately. Revert a failing presentation change independently.

**Open decisions.** None block the first delivery. This plan assumes the current local workspace release. If an older distribution still uses hosted callbacks, confirm compatibility before T7. The web audit leaves live provider, native and full theme coverage open.

## Sources

Accessed 2026-12-15. [W3C reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html) informs the narrow viewport checks. [Text contrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) and [target size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) inform recovery controls. WCAG 2.2 AA uses 24 × 24 CSS px with exceptions. The proposed 44 px action follows local controls. [GOV.UK user stories](https://www.gov.uk/service-manual/agile-delivery/writing-user-stories) informs the outcome-based checks. These sources do not establish conformance.
