---
type: research
id: tiimo-comparison
title: Yatma and Tiimo compared
status: mixed
summary: What Tiimo does better than Yatma 1.2.0, what Yatma does better, and which ideas are worth taking.
tags:
  - yatma
  - ux
  - research
updated: 2027-01-02
sources:
  - https://apps.apple.com/us/app/tiimo-to-do-list-planner/id1480220328
  - https://www.tiimoapp.com/
  - https://www.tiimoapp.com/resource-hub/how-to-start-planning
---

# Yatma and Tiimo compared

Tiimo gives you a day to look at: a timeline you fill in. Yatma gives you a stack to work down: one order, and a finish time worked out from it. Keep that difference. Take Tiimo's ideas about reaching you and lowering effort, and leave its decoration.

Tiimo here is version 3.75.1 as its maker describes it in the store listing, screenshots and website. Nobody has used the app for this comparison. Yatma is version 1.2.0, from its code and the screenshots in `docs/pr-evidence/`.

## Compare

| Area | Tiimo | Yatma | Better |
| --- | --- | --- | --- |
| Shape of the day | Timeline under Anytime, Morning, Day and Evening, with a week strip | One ordered stack with a start and end time for each item | Yatma for doing, Tiimo for seeing |
| Fixed times | Items sit at a clock time | Every time follows from the order. A 2 pm call can't be pinned | Tiimo |
| Writing things down | Typed or spoken dump becomes proposed tasks, and you choose which to keep. A photo of a list works too | One line on Tasks. On Today, the form is below the whole stack. Assistant and voice are planned | Tiimo |
| How long things take | AI suggests it | A usual length you adjust, then the time actually spent is recorded | Yatma's records, Tiimo's effort |
| Focus | Progress ring, task icon, +5, pause, timed subtasks, music | Large countdown, ±5, finish, what comes next, three sounds | Level. Tiimo shows steps |
| Finishing | Tick it | A task asks how long it took, with a way to skip | Tiimo |
| End of day | A "Review Today" notice, and one tap moves what's left to tomorrow | A review with a load bar and reasons for each suggestion | Yatma's review, Tiimo's nudge |
| Outside the app | Alarms, widgets, Live Activities, Dynamic Island, Watch | Nothing yet. Reminders are step 3 of the plan | Tiimo |
| Mistakes | Not described in the pages read | Undo for several changes, keeping later edits | Yatma |
| Breaks and overload | Energy and mood check-ins | Breaks added as work adds up, and a bar that turns red | Yatma |
| Cost and data | Free tier, paid Pro for AI breakdown, custom widgets and more | Open source, saved on the phone, no account | Yatma |

## Worth taking

All eight are built in version 1.3.0. The table is as it was written, against 1.2.0. Number 8 reads lines on the phone with no AI, so steps 6 and 7 of the plan still apply. Number 7 has not been seen on a real iPhone.

| # | Idea | Why | Size | Where in the plan |
| --- | --- | --- | --- | --- |
| 1 | Show the steps of a task in Focus, and tick them there | Yatma already keeps a checklist, and Focus hides it | Small | New |
| 2 | Finish in one tap, then offer "25 min · change" | The question interrupts the moment of being done. Undo and time correction already exist | Small | New |
| 3 | One button to move what's left to tomorrow | Closes the day without sorting each item | Small | New |
| 4 | Add from the top of Today | Adding gets harder as the stack grows | Small | New |
| 5 | Tell me when time is up, and invite me to review | A timer you must watch is easy to lose | Medium | Step 3 (PLAYER-004, REVIEW-002) |
| 6 | Pinned times: an item that stays at 2 pm while the stack flows around it | Without it, the finish time is wrong on any day with a meeting | Medium to large | New |
| 7 | Running item on the Lock Screen and Dynamic Island | The best of Tiimo: the day stays in view | Large | New |
| 8 | Brain dump to proposed tasks, ticked before they are saved | Lowest effort way in | Large | Steps 6 and 7 |

For 7, [`expo-widgets`](https://docs.expo.dev/versions/v58.0.0/sdk/widgets/) does Live Activities. It needs a development build and does not run in Expo Go. Check that Strata allows it before planning around it.

A further idea, not from Tiimo: suggest a task's length from what similar finished tasks really took. Yatma records that already, and it needs no AI.

## Leave

- **Emoji in pastel circles.** This is most of what reads as childish. Yatma's quiet covers are enough, though initials say little for a task with no project.
- **Collectible orbs and rewards.**
- **Mood tracking.** It is a different product.
- **Large serif headlines and sparkles.** They are store marketing as much as product.
- **A day that an AI reshuffles by itself.** Propose changes, and let the person accept them.

## Limits

User complaints about Tiimo name a crowded day view, AI mistakes, bugs and billing. These come from store reviews and roundups, which are anecdotes: [App Store reviews](https://apps.apple.com/in/app/tiimo-daily-to-do-list/id1480220328?see-all=reviews&platform=iphone), [a review roundup](https://one-by.one/blog/tiimo-review/). Before building 6 or 7, spend a week with Tiimo's free tier to check how they behave.
