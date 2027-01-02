---
lastUpdatedAt: 2027-01-02
status: in progress
---
# Yatma · Matching the original

The goal is a Strata version of Yatma that does everything the original does. This plan lists every feature of the original, says whether the Strata version has it, and puts the rest in order.

The list follows the original’s own [feature index](https://github.com/danalexilewis/Yatma/blob/66cb2c9/docs/feature-index.md), read on 26 December 2026. The original is this repository at commit `66cb2c9`. This version replaces it when it is merged into `main`, so that waits until the steps you want at launch are done. It has 50 outcomes, each with a short name such as TASK-001. All 50 are here. Features that the index doesn’t name separately are in the last table.

## Where it stands

The Strata version has the planning half: tasks, projects, today’s stack, Focus, the review and routines, with its look and its sounds. It has no assistant, contacts, mail, notifications, files or accounts. The README called these “left out”. They are now on the list to build.

Of the 50 outcomes, 20 are built, 5 are partly built and 25 are to build. Steps 1 and 2 are done, and the reminders from step 3.

Version 1.3.0 also adds things the original doesn’t have: pinned times, several tasks at once, steps in Focus, and the Lock Screen. [The comparison with Tiimo](tiimo-comparison.md) says why.

## Every feature

**Built** works now. **Partly** works, but does less than the original. **To build** is not there yet. The last column is the step that finishes it.

### Tasks

| ID | Feature | Now | Step |
| --- | --- | --- | --- |
| TASK-001 | Create and edit a task | Built | – |
| TASK-002 | Finish a task and open it again | Built | – |
| TASK-003 | Description, checklist and priority | Built | – |
| TASK-004 | Undo a group of changes, with a reason, and keep later edits | Built | – |
| TASK-005 | Filter, sort and change several at once | Built | – |
| TASK-006 | A picture for each task, with something sensible when there isn’t one | Built | – |
| TASK-007 | Add your own private pictures | To build | 8 |
| TASK-008 | A day to do it, separate from the day it is due | Built | – |
| TASK-009 | Delete a task and bring it back | Built | – |

### Today, Focus and routines

| ID | Feature | Now | Step |
| --- | --- | --- | --- |
| TODAY-001 | Put the day in order, move things to later, take them off | Built | – |
| TODAY-002 | Activities and breaks | Built | – |
| TODAY-003 | Correct the time you recorded | Built | – |
| PLAYER-001 | Time your work, and change how long it gets | Built | – |
| PLAYER-002 | Routines you can use again | Built | – |
| PLAYER-003 | Forest, rain and sea sounds, with their own volume | Built | – |
| PLAYER-004 | A reminder when the time is up | Built. Not yet tried on a phone | – |
| PLAYER-005 | Say so when reminders aren’t available | Built | – |

### Projects and pages

| ID | Feature | Now | Step |
| --- | --- | --- | --- |
| PROJECT-001 | Create, describe and archive projects | Built | – |
| PROJECT-002 | Wrap up a project and keep what was learned | To build | 6 |
| PAGE-001 | Read, edit, pin and restore pages, and ask about one | To build | 6 |

### Conversation and the assistant

| ID | Feature | Now | Step |
| --- | --- | --- | --- |
| CHAT-001 | Live task lists inside messages | To build | 5 |
| CHAT-002 | Search messages and tasks | Partly. Tasks only | 5 |
| CHAT-003 | Copy text from a reply | To build | 6 |
| CHAT-004 | Open and share a text file from a reply | To build | 6 |
| CHAT-005 | Mention a task or project with @ | To build | 5 |
| CHAT-006 | Stop a reply, or pick it up again | To build | 6 |
| CHAT-007 | Speak instead of typing | To build | 7 |
| CHAT-008 | Write something down quickly, with a receipt | Partly. No receipt | 5 |
| CHAT-009 | Ask for a message or report to keep | To build | 6 |
| CHAT-010 | Plan a day with the assistant | To build | 6 |
| TRIAGE-001 | Four ways to prioritise, played as cards | Partly. The matrix only | 5 |
| TRIAGE-002 | Choose which of those you use | To build | 5 |

### The review and mail

| ID | Feature | Now | Step |
| --- | --- | --- | --- |
| REVIEW-001 | Go through what needs a decision, with no signal | Partly. Tasks, not messages | 9 |
| REVIEW-002 | An invitation to review, at the time you choose | Built. Not yet tried on a phone | – |
| GMAIL-001 | Connect Gmail, read matching mail, disconnect | To build | 9 |

### Settings

| ID | Feature | Now | Step |
| --- | --- | --- | --- |
| SETTINGS-001 | Keep an assistant key with your account | To build | 8 |
| SETTINGS-002 | Keep an assistant key on this device | To build | 6 |
| SETTINGS-003 | Teach the assistant a skill, and remove it | To build | 6 |
| SETTINGS-004 | Light, dark and accent colours | Built | – |
| SETTINGS-005 | Export your history | To build | 4 |
| SETTINGS-006 | See how much of the assistant you have used | To build | 8 |
| SETTINGS-007 | Check the connection to the server | To build | 8 |
| SETTINGS-008 | Send dictation without checking it first | To build | 7 |

### Accounts and moving between devices

| ID | Feature | Now | Step |
| --- | --- | --- | --- |
| AUTH-001 | Sign in and out, with each account kept apart | To build | 8 |
| AUTH-002 | Delete your account for good | To build | 8 |
| LOCAL-001 | Use it without an account | Partly. One workspace, no assistant | 6 |
| SYNC-001 | The same tasks on every device, even after no signal | To build | 8 |
| SYNC-002 | Refuse a version too old to read the data safely | To build | 8 |
| WORKER-001 | A health check on the server | To build | 8 |
| NAV-001 | Move between the parts, and jump straight to one | Built | – |

### Also in the original

The index doesn’t give these their own ID.

| Feature | In the original | Now | Step |
| --- | --- | --- | --- |
| Drag between today and the suggestions, or to “Later” | `src/features/home/ReviewDrag.tsx` | Built | – |
| “Follow up in one week” and “in two weeks” | `src/application/replyFollowUp.ts` | Built | – |
| Contacts, and what people owe you | `src/features/contacts/` | To build | 3 |
| Tasks as Markdown files, in a folder you choose | `src/db/taskFolder.ts`, `src/db/documents.ts` | To build | 4 |
| Talk through your list | `src/features/home/reviewSpeech.ts` | To build | 7 |
| Dictation that stays on the phone | `modules/local-speech` | To build | 7 |
| Open Grok Bot | `src/sync/grokBotLink.ts` | To build | 6 |
| Set up your own storage at Cloudflare | `src/features/auth/CloudSetupGuide.tsx` | To build | 8 |
| Settings in sections, with a link to each | `src/features/settings/SettingsLayout.tsx` | Built, for what works so far | – |

File names are from `apps/mobile/` in the original.

### Not planned

- **The original’s website.** It is a separate site about Yatma. The Strata version has its own handbook, on the canvas.
- **Ideas the original has not built.** Shared projects, project retrospectives and learning your preferences are in its plans, and not in the app.

## The steps

Each step ends with something you can try. Every step also updates the handbook, the previews, the tests and the README. Steps 1 to 4 need no account and no signal.

1. **Finish the everyday work.** Done, 26 December 2026. Filters, sorting, choosing several, deleting, dragging, swiping, covers, bookmarks, correcting time, and undo that keeps later edits. What still needs a phone is under “How it is checked”.
2. **The look and the way around.** Done, 26 December 2026. Dark mode and accents, sounds in Focus, a wide layout for tablets and desktops, jumping straight to a task, and settings in sections. What still needs a phone is under “How it is checked”.
3. **People and reminders.** Contacts, what they owe you, and the notification for a reply that is due. The other two are done.
4. **Your files.** Tasks and projects as Markdown files, and the export of your history. The history that export needs comes first.
5. **The conversation, without the assistant.** One long thread, with quick notes, live task lists, mentions, search and the four ways to prioritise.
6. **The assistant.** Your own key, the tools it may use, a card for each change with undo, planning a day, skills, pages, and text to copy or share.
7. **Your voice.** Dictation, and talking through your list.
8. **Accounts and several devices.** Sign-in, a server, sync, pictures, usage and deleting an account.
9. **Gmail.** Reading matching mail, and what needs a decision.
10. **Ready to publish.** Builds for iPhone and Android, under the original’s name in the stores, `com.yatma.app`, and its Expo project, with a higher version number than 0.2.0. Until step 8 nobody signs in, so the stores ask only for a privacy page. It also needs a first start for a new person: an empty workspace with a short welcome. Today it opens on made-up tasks, which are there to try it with.

## What Strata needs

| Need | For step |
| --- | --- |
| **Run** may reach a phone app’s own server. Added on 26 December 2026 | 8 |
| **Run** may reach one named outside address, for the assistant | 6 |
| Canvas stand-ins for notifications on a schedule, the clipboard and sharing | 3, 6 |
| A stand-in for `expo-crypto`, if a task that names an email address should show that person’s Gravatar, as in the original | Any |

## How it is checked

- A test for each operation, as now, and one for each rule that comes from the original’s tests.
- Each screen used in a browser, at phone, tablet and desktop widths. Headings and tabs must not move.
- Files, sounds, notifications and speech need a real phone. A step says so until somebody has tried them.
- Step 1 was used in a browser only, with a mouse, with touch and with the keyboard. On an iPhone and an Android phone, somebody still needs to try:
  - dragging by the handle, and that the list keeps still under it and scrolls near its edges
  - swiping a row, and scrolling when the thumb starts on one
  - VoiceOver and TalkBack: “Move up” and “Move down” on a handle, and choosing several tasks
  - a cover from a link in the notes. A browser isn’t allowed to read other sites, so it only shows the site’s icon
- Step 2 was also used in a browser only. The sounds were measured there: each plays, follows the volume, stops, and starts over without a gap. On an iPhone and an Android phone, somebody still needs to try:
  - the sounds: whether they loop without a gap, play with the silent switch on, and stop for a call and when you leave Yatma
  - the first moment of opening, in light and in dark. The screen before the app has loaded follows the device, and not a choice made in Yatma
  - that the keyboard, the messages and the bar at the top follow the look
  - an iPad, turned both ways and beside another app
  - Safari, which also asks for a press before it plays a sound
- The assistant is tested with a pretend model. A real one needs your key, and costs money.

## What step 1 does differently

- **Undo with one tap** is still at the top of each tab, and doesn’t ask why. **Recent changes** undoes several together, and asks for a reason as the original does. The list starts again each day and holds 20 changes.
- **Your own order** is still the usual order of the task list. The original’s five are under **Filter and sort**.
- **Several tasks at once** can also get a day or a priority, or be deleted. The original only sets the project.
- **A deleted task comes back as it was**, even if it was finished. The original opens it again.
- **Pictures are web addresses.** Photos from the phone wait for TASK-007 in step 8, because the text the workspace is saved as has little room.
- **A site’s icon comes from the site itself.** The original asks Google for it.

## What step 2 does differently

- **One choice of colour, not two.** The original also has a choice of surfaces. Here the background follows the colour you choose.
- **A sound starts when Focus opens**, or when you change it. It then goes on while you look at other screens, as in the original, and stops when you leave Yatma.
- **The sounds are the original’s**, made by the same program. They are packed as AAC, because Strata opens files of up to 500 KB. They hold no recordings, so they come under this repository’s licence.
- **The menu is always there in a wide window.** The original can fold it away, and has a drawer on a phone. Here a phone keeps its tabs.
- **Jump to… is on phones too**, and also finds the parts of the settings.
- **Settings has four parts.** The others arrive with the steps that need them.

## Decisions for you

| Question | Default | The alternative |
| --- | --- | --- |
| **What does the assistant run on?** | OpenRouter, with your own key on the device, like the original | Anthropic’s API directly |
| **Where do accounts live?** The original uses Clerk and Cloudflare | A small server of our own, with codes by email and its data in Turso. SQLite on your own computer | Clerk and Cloudflare. Strata would have to allow both |
| **How does sync settle two edits?** The original has since stopped sending task changes to its server, and is rethinking this | Wait until step 8, and copy what the original has settled on | Build the older design now |
| **Gmail** needs a Google project that Google has checked | Leave it until step 9 | Leave it out |
