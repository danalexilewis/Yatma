---
type: plan
id: plans-project-retrospectives
title: "Project README and retrospective Context"
status: proposed
summary: "Proposes project README and retrospective Context documents and an explicit apply step."
tags:
  - yatma
  - projects
  - context
---

# Project README and retrospective Context

2026-12-15 · Proposed implementation plan

Remove Handbook from projects. A project can start with neither document. README tells people what the project is and how to work on it. Context tells the agent what to remember next time. People build it over successive retrospectives with the agent.

## What exists

- [Project navigation](../../apps/mobile/app/project/%5Bid%5D/_layout.tsx) exposes Handbook and Context. [Project screens](../../apps/mobile/src/features/project/ProjectSectionScreens.tsx) list pages and preview model input. [PageKind](../../packages/core/src/schemas.ts) distinguishes brief and page.
- [buildContext](../../packages/core/src/buildContext.ts) uses project briefs, including first lines in general chat, and page summaries. The [curator](../../apps/worker/src/curator.ts) writes briefs and pages. Removing a tab alone would leave automatic writes active.
- [ThreadComposer](../../apps/mobile/src/features/chat/ThreadComposer.tsx) already offers slash commands and [mentions](../../apps/mobile/src/features/chat/mentions.ts) with stable IDs. [Skills](../../packages/core/src/skills.ts) and [worker turns](../../apps/worker/src/agent/turn.ts) show how a built-in interview starts. The create-skill trigger checks the current message, so follow-up answers need explicit handling here.

## First delivery and assumptions

1. Offer an editable Markdown README in Overview and keep Context inspectable alongside the bounded prompt preview. Empty views offer **Add README** and **Start retrospective**. Opening either creates no record. README stays out of automatic prompts.
2. Start with `/retrospective` and at least one selected `@project` or `@task`. From a project, insert its visible reference. From general chat, open the existing picker. Project alone reviews the project. Tasks alone infer their shared project. Both focus the discussion on those tasks within the named project. Show the resolved target. Ask for corrected selection on missing, stale, archived, unassigned or conflicting references. Never infer from a title or silently move a task.
3. Review prior Context and relevant work. Ask what worked, what got in the way and what to change next time. Propose only durable lessons grounded in the discussion. For example, after a delayed launch, suggest “Confirm the reviewer before scheduling release.” A later review can refine or retire that lesson. Preserve unrelated guidance and skip a write when nothing changed.
4. Show the proposed change with the project name and source links. Let the person apply or discard it. Applying saves one undoable revision. Later project turns use the revised Context. A transcript, a new task, and an account-wide skill are all outside this save.

One project per review, explicit Apply, README placement and legacy brief reuse are proposed defaults. No blocking product decision. Defer cross-project synthesis, scheduled reviews and automatic README generation.

## Interfaces and compatibility

- **Selection and interview (T3–T4).** Mobile sends the existing formatted references in user text. Core resolves IDs against account state and returns one project and deduplicated task IDs or a correction prompt. Worker binds the scope to the initiating chat message, carries it through replies and closes it on apply, cancel or replacement. Scope drives the review even in general chat without reassigning the chat. Treat quoted text and model output as evidence only.
- **Draft and apply (T2–T4).** Reuse the journal and chat card pattern. The agent proposes a bounded replacement body. The host attaches the initiating message, resolved IDs and base revision or absence. Mobile displays the difference and submits the draft identity on Apply. Revalidate ownership, membership, active draft and revision at commit. Reject stale drafts for refresh and make repeat taps idempotent. Use shared Effect schemas and the existing mutation boundary. If a wire change is needed, define it once in @yatma/contracts per the [interface guide](../internals/interfaces.md). No independent retrospective service.
- **Storage and reads (T1–T2).** Prefer the existing project brief as initial Context, visibly identified as inherited until reviewed. Leave personal Me separate. Give README an explicit singleton identity per project, never match a page by title. Prefer a project field if replay and undo support it. Reuse page storage only if it can enforce uniqueness and exclude README from page tools and prompt assembly. Keep historical pages and links readable through a legacy reader or export from Overview. Redirect the old section URL there. Do not concatenate pages into Context or delete history.

## Implementation checklist

- [ ] **T1 · Compatibility fixtures** (none). Trace page writes, pins, generic tools, sync, export and undo from core through mobile and worker. Replay empty, personal, duplicate-brief and pinned-page fixtures. Record the README representation, deterministic brief selection, recovery of extra records and old-client write policy in [interfaces](../internals/interfaces.md). Verify every original body is recoverable before changing readers.
- [ ] **T2 · Document semantics** (T1). Implement separate selectors and journal mutations in core, projections and export on mobile, and write checks in the worker. Stop project curation and generic project knowledge writes while preserving personal and chat metadata behavior. Test replay, undo, concurrent creation, ordinary chat and prompt budgets. Verify README and historical pages never enter automatic input and the preview matches the builder.
- [ ] **T3 · Skill and selection** (T1). Add the built-in command to skills, Settings and composer. Preserve any saved skill with a colliding name and disambiguate it in Settings. Test project only, task only, both, multiple same-project tasks, duplicate names, renamed targets, plain text and invalid combinations. Verify keyboard selection and dismissal on web.
- [ ] **T4 · Guided review** (T2, T3). Wire scoped follow-ups, proposal rendering and Apply through worker turns, core tools and mobile chat. Test a scripted multi-turn review across reload, cancellation, no change, replayed Apply, moved tasks and concurrent edits. Only a valid Apply changes the target Context.
- [ ] **T5 · Project experience** (T2, T4). Replace Handbook navigation, implement Overview editing, legacy access and Context launch. Check a fresh project, existing deep links, README edit and clear, and review from general and project chat. Confirm no project Handbook actions remain.
- [ ] **T6 · Acceptance and rollout** (T5). Update [product](../product.md), [agent guidance](../internals/agent.md), [private alpha](private-alpha.md), feature index and proposed web coverage in `e2e/web/local.spec.ts`. Run relevant core, worker, mobile and web suites. Demonstrate two reviews that refine one lesson, sync to another client, inspect next-turn input and undo the second revision. Verify README and another project remain unchanged. Record simulated, live-provider and native evidence separately. Deploy compatible readers and write guards before enabling Apply. On regression disable new writes, retain readers and journal history.

## Risks

Qualitative estimates for the proposed change.

| Risk | Likelihood | Impact | Mitigation and task | Remaining concern |
|---|---|---|---|---|
| Hidden legacy pages strand notes | Medium, projects may have pins | High, knowledge becomes inaccessible | T1, T5 replay and recovery links | Users may need to consolidate notes |
| Old writers replace reviewed guidance | Medium, curator writes today | High, accepted lessons lost | T1, T2, T6 guard writes and test mixed versions | Offline clients may need refresh |
| Task moves or stale drafts target wrong work | Medium, review spans turns | High, incorrect future guidance | T3, T4 recheck IDs and revision | Review may need restarting |
| Accumulated lessons exceed prompt budget | Medium after repeated reviews | Medium, guidance omitted | T2, T4 consolidate and show actual bounded input | Some detail may remain outside prompt |

## External guidance

Consulted 2026-12-15. The [Scrum Guide retrospective section](https://scrumguides.org/scrum-guide.html#sprint-retrospective) informs the questions and focus on useful improvements. No sprint cadence is required. The [W3C combobox pattern](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/) informs T3 keyboard checks for arrow navigation, Enter and Escape. Storage, scope and approval choices are project-specific proposals.
