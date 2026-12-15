---
type: product
id: product
title: "Yatma — product"
status: mixed
summary: "Product workflows, design targets, and walkthroughs for Tasks, Conversation, Today, and settings."
tags:
  - yatma
  - product
  - workflows
---

# Yatma — product

Yet Another Task Management App: an iOS-first Expo client, a Cloudflare Worker, and a shared `core` package.

## Outcome

- **Plan through conversation.** Talk with Yatma to work out a manageable stack for the day.
- **Work through Today.** Arrange chosen commitments and enter a dedicated focus scene with simple work controls.
- **Tasks by voice or chat.** A cheap agent answers questions about past tasks and applies several changes from one dictated sentence.
- **Curated knowledge.** The agent keeps a Brief and a Handbook for each project (plus a personal “Me” brief).
- **Live task widgets in chat.** Replies embed task blocks with working checkboxes;
  task details open over the conversation and link to the associated project.
- **Copy and files from chat.** Ask for an email or a report and take it away
  with Copy, Open, Download or Share. Images stay out of scope.
- **A playable day.** Arrange today's task stack, load an opening routine, and
  press Play to track work, adapt estimates, and make room for micro breaks.

## Principles

- **Good without the agent.** Task management must work great by hand. The agent speeds things up; it does not replace the UI.
- **Every change is an event.** Each event records who made it (actor) and why (reason). Reasons are optional for you and required for the agent. History, Undo, and “why did this move?” come from those events.
- **Apply first, undo later.** The agent applies changes immediately. Each agent turn is one undoable batch—no confirm dialogs.
- **Cards stay live.** Task and page cards reference those entities instead of copying them, so they always show current state.
- **Takeaway cards are snapshots.** Copy and file cards hold the words from that turn so they can leave the app.
- **Curated context.** The agent sees a Brief, open tasks, and pinned pages—not an ever-growing transcript.

## Tasks inside chat

Product direction and local implementation updated on 2026-11-11. The home tab is one permanent chat
thread; there is no chat list, separate Chat tab, or new-conversation flow.
The implemented local surface replaces the earlier collapsing priority-list design.
See the [next-build execution ledger](plans/next-build.md#execution-ledger--2026-11-10)
for tested behavior and outstanding native/cloud acceptance.

![Original visual reference for task typography](references/chat-task-list.png)

- **Conversation is the home surface.** Open at recent conversation. Task lists
  in bulk replies start collapsed. Expand the count to see the tasks.
  Consecutive list receipts merge into a single list with each task shown once.
  A link to Today follows the latest message.
- **Many appearances, one task.** The same task may appear in several replies.
  Every occurrence reads current shared task state. Checking one completes the
  task everywhere; unchecking another reopens it everywhere. Manual changes commit
  locally and work offline; remote updates use the existing sync path.
- **Stable lists with live fields.** Each reply retains its task membership,
  order, and commentary. Completion changes the circle in place; it does not
  remove or regroup the row. Titles, status, project, and updated date stay live.
  A new list request can return a different selection. Event-time completion
  records remain available in task details.
- **Details stay close.** Show a checkbox, title, project (or No project), and
  last-updated calendar date. Selecting the title opens a detail sheet/dialog
  over the conversation, with editing, history, recovery, and Open project.
  Closing it preserves the thread's reading position and draft.
- **Projects remain the grouping model.** A task belongs to one project or stays
  unassigned. Project views remain available independently of chat. Task blocks have
  no drag handles.
- **Conversation is the query and planning layer.** Ordinary text goes to the LLM.
  The end of Conversation links to Today and shows linked mail updates.
  Use `/list` or `/list today` to jump to the full day offline. Open a task
  for details or use its speech bubble to read linked Gmail updates from Yatma.
  Linked messages stay available after reading. In Needs review, Link to task
  attaches mail to existing work. An enabled Gmail thread import can attach
  later replies to that task. Ambiguous mail stays in Needs review.
  During review or prioritisation the composer gives way to activity controls.
  Confirm saves staged changes and leaves a collapsed record. Cancel asks before discarding them.
  Ordinary task references in replies still reflect the latest saved state. `/eisenhower`, `/importance`,
  `/rank`, and `/cards` open an approved judgement method as an interactive card in
  the thread. On desktop the card grows in the thread; from iPad mini portrait down
  it fills the thread pane when scrolled into view, without an inner scroll.
  Asking to reconsider relative priority opens the same kind of card
  instead of an interview. `/search` looks through past conversations and tasks and
  opens the matching message or task. `@` searches committed tasks and projects,
  inserting references with stable identity. Task/project mentions resolve live names
  and open the existing detail views. There is no Message/Task/Project mode selector
  or Projects/Matrix shortcut above the input.
  Direct task capture remains available from New task. Messages and local command
  results commit before the input clears; failures retain the draft.
- **Choose the day together.** The model can inspect the backlog and a calendar
  day's entries, allocations, recorded intervals and preferences. Explicit daily
  changes use one atomic `plan_day` batch; discussing a suggestion does not add
  commitments. Device planning date/timezone travels with the turn. The model
  uses existing briefs/history as evidence and asks when preferences are unknown.
  Automatic preference learning and proactive morning delivery are future work.
- **Bound the presentation.** Open at the bottom on the latest page. Scrolling up
  pages older messages through to the first one and keeps the loaded tail. Virtualize
  task occurrences. A task loaded from old history still resolves current state.
  Preserve the reader's position while they are reading earlier messages, with a
  Jump to latest action. The starting page is 50 messages. Database hydration and
  model context have separate bounds and workstreams.
- **Quiet, readable rows.** Use the existing pine palette and system type in light
  and dark mode, with a narrow readable column on larger screens. Open circles
  are outlined; completed circles are filled. Titles remain readable without
  strike-through. Standalone task references become interactive blocks; prose
  references remain compact links. Repeated task appearances are intentional.
- **Preserve the application path.** All manual writes use the atomic offline
  mutation service and show save failures. Keep agent change summaries and Undo
  distinct from task status edits. Agent responses still require a connection.

Existing project assignments are preserved. Legacy headings and tags become
projects, reusing active projects with the same normalized name. An unassigned
task with one distinct tag gains that project; tasks with several tags remain
unassigned. The atomic conversion retains old values in the event journal.
Verification is recorded in the private-alpha plan; web preview evidence does
not establish native gesture or dictation acceptance.

While chat is waiting, a compact speech bubble shows an emoji and three animated dots.
The emoji changes when Yatma receives a tool event. When an assistant adds a task to Today,
the saved change card links to the task and includes Undo. From Tasks, the scheduling shortcut
confirms the change in place after saving.

## Copy and files from chat

Local implementation delivered; native share-sheet, clipboard, and connected-model
acceptance remain pending. See the
[Gurki acceptance model](specs/chat-deliverables.spec.md).

When someone asks for words to paste, or for a report they will keep or send, the
spoken reply stays short. The usable result is a card under that message.

- **Copy.** An email, message, or blurb appears as a card with the exact text
  and a Copy action. What is on the card is what lands on the clipboard.
- **File.** A report or document appears as a card with a `.md` or `.txt`
  filename and an excerpt. Open shows the full read-only snapshot. Download on
  web saves the complete UTF-8 file. Share on iOS and Android uses a temporary
  file and the system share sheet. If either fails, use Copy. For a denied
  clipboard request, allow access and retry. Compare the last line, accents and
  line breaks in a separate app. A later revision leaves the old card unchanged.
- Snapshots belong to that turn. They do not become tasks or handbook pages.
  Images are declined. Mail, Slack, and other integrations can come later.

## Home and morning review

Yatma opens to **Today**. Select the Yatma mark or the first navigation item
to return to your tasks, activities and breaks. Choose **Add task**, enter a title and
select **Add to Today**. Choose **Start in Focus** to start the timer.
Choose **Add an activity** to enter its name and duration in minutes.
New workspaces have no opening routine. Pick one in Routines if you want a recurring start.
Under **More options**, **Templates** adds missing
items from a routine without changing your default opening routine.
Choose **Insert break** in the same menu for a pause. The stack summary includes
activities and breaks. The review budget measures tasks only.

**Plan today** offers manual task selection or AI setup when you have no model key.
You can use Today and Focus offline. For AI, review the data sent and costs in
**Settings → AI chat** before entering a personal OpenRouter key.

Use **+** on a suggestion to start now, set it next or add it to the end. Use **−** on a planned task to defer or cancel it. Select **Review today's tasks** or **Review plan** to edit estimates and your budget inline.
**Settings → Morning review** controls the prompt on Today. The default is
8:00 a.m. in the device's timezone. Completing a review hides the prompt for
that date on this workspace copy. You can reopen the review at any time.

Open **Review today's tasks** and set how many minutes you have for tasks.
The budget defaults to 480 minutes and is saved for this date on this workspace
copy. The load counts open tasks using today's allocation, then the original
estimate or the default allocation. Breaks and standalone activities are excluded.

**Suggested for today** starts with linked replies and due follow-ups, then
unfinished work from the past seven days, captures and saved priorities. Each
task appears once. Check the estimate before adding a task.
Changing today's minutes preserves an existing original estimate. The load
shows time left or over. You can also mark a task **Done**, move it to
**Tomorrow** or **Next week** (Monday), or **Cancel** it. Deferring keeps
deadlines intact. Running tasks stay in Today.

Select **+** beside a suggestion to choose its place in Today.

- **Start now** starts the timer and puts interrupted work next.
- **Set next** puts the task after the running item, or first if the timer is off.
- **Add to end** puts it last in the stack.

Select **−** on a planned task to choose **Tomorrow**, **Next week** (Monday)
or **Next month** (the first day of the following month). **Unschedule** keeps the task open without a date. **Cancel task**
lets you enter an optional reason before confirming. The reason is saved in
task History. **Keep task** discards the draft. Pause a running task in Today
before deferring or cancelling it.

During review on Today, drag a card by its handle to reorder either list or move it between
**Today's tasks** and **Suggested for today**. An empty Today shows where to
drop the first task. Moving a suggestion into Today uses the minutes shown on
the card. Moving it back frees that time and keeps it in Suggested for this
planning day, even after you finish the review. Your overall priorities stay
the same. A new linked reply can move a task back to the top.

Drag the handle to **Later** on the right to choose a preset or enter a
future date. Cancel leaves the plan unchanged. To use the other edge,
select **Left** under **Settings → Morning review** and save. You can also tap
the handle or focus it and press Enter for the same moves. **Undo** reverses
a saved move.

After sending someone a message, open the task and choose **Set a follow-up**
and either **Follow up in 1 week** or **Follow up in 2 weeks**. This takes it
off the plan. If you hear nothing, the task returns as a suggestion on that
date. For an offline reply, choose **Manage follow-up → Reply received**.
To send a second request and restart the wait, choose a new interval.

Replies and due follow-ups also appear on Today after you finish the review.
A newer imported reply linked to the task takes precedence over its reminder.
Select the task to read the thread. Multiple messages share a single suggestion.
If you already planned the task, look for **New email** on its existing row.
In Chat, **Needs review → Link to task** connects an unmatched message.
Automatic matching of later imports requires the [Gmail thread setting](development/gmail.md).
Yatma cannot see when you send a message. Start the wait yourself.

**Complete without logging time** leaves the duration unknown. To record time, enter total minutes and choose **Save and complete**.
Today's live timer and the estimate are references. A report covers work
across all days. The optional prompt stops at 100 distinct completed tasks
with recorded time in this workspace. Reopening clears the report, and deleted
or cancelled tasks do not count. Open a completed task to correct or add time.
The review compares estimates with reported time for tasks that have both.

Hover over a row or focus it with the keyboard to reveal desktop shortcuts.
On touchscreens a swipe reveals buttons. Tap a button to act, or tap the
shifted row to close it. Review rows and Tasks also have a **…** button. In Today,
tap a row to open details or **…** for playback controls. Use **−** to skip a break or remove an activity after confirmation. Drag the handle to reorder.

| Row | Swipe right | Swipe left |
| --- | --- | --- |
| Suggested for today | Done, Cancel | Tomorrow, Next week |
| Today's tasks in morning review | Move up, Move down | Suggest |
| Open task in Tasks | Today or Off today | Tomorrow, Next week |
| Today stack | Play or Pause, plus Finish for the current item | Later, Tomorrow |

Use the row controls to change the order or take a commitment off today.
Use **Talk through your list** with
connected transcription, or type short instructions using the visible task
titles. Try “Add Budget check”, “Remove Supplier quote”, or “Move Payroll first”.
Preview the changes, then apply them as one undoable edit. Manual review and
typed previews work offline.

## Daily stack and player

Local implementation delivered; device/backend acceptance remains pending. See the
[daily-stack plan](plans/daily-stack-player.md) and
[Gurki acceptance model](specs/daily-stack-player.spec.md).

Today is a dedicated ordered work stack with Play/Pause, basic allocations,
actual time, and a forecast of what follows. Chat remains a conversation; both
surfaces reference the same durable tasks. Today's order is independent of global
task priority, and a time allowance expiring never marks a task done.

Extend an allocation to push later projected times back, move an unfinished item
to the bottom for another attempt today, or defer it to the top of tomorrow's work
queue. Preserve actual time, task/project identity, context requirements, and due
dates. Removing a task from today does not delete it or create an automatic next-day
commitment. Priority, scheduled dates and genuine deadlines inform what to work on.

Templates pattern the opening, followed by the remaining tasks in their existing
order. The admin example is **10 minutes mindfulness → 5 minutes reprioritisation
→ 30 minutes clear email → remaining queue**. An explicitly loaded preparation
routine can precede carried work; deferred tasks keep priority within the work queue.
Template instantiation and today's later edits must not rewrite past days.

Opening Today preserves carried work and instantiates the chosen opening routine
once. It does not silently add the backlog. Tasks enter the stack through explicit
manual selection, a loaded routine, or a requested LLM plan change. Automatically insert breaks every two
hours of planned work by default, with configurable interval, duration, and off
switch, so the day is ready to play. Tasks and breaks remain reorderable; insert,
resize, skip, or remove a break manually without automation immediately restoring
it. Reopening Today preserves those edits. Break time is separate from work time;
skipping a break does not count as rest. Estimates carry no failure penalty.

Focus mode is the sole player surface. On desktop, the timer, current task,
scrollable upcoming stack and end forecast occupy the left third; full-height
ambience fills the right two thirds. Task titles open the same detail dialog used
elsewhere. Basic controls play/pause, adjust allocation and finish the current
item. On mobile, the scene fills the screen with current-task controls at the
bottom; scrolling continues into the upcoming stack below the scene. Today retains
planning/adaptation actions. There is no separate floating player or compact dock.

Original bundled forest, rainy-window and coast scenes accompany continuous
forest/rain/ocean soundscapes. A sliding scene chooser controls scene, gain and
mute independently of work state. Focus entry uses a restrained slide/fade and
honors reduced motion. Workspace navigation uses four bottom tabs through 768 logical pixels.
The four tabs are **Today**, the named assistant, **Tasks** and **More**.
Tab roots have no Back or Close button. Projects, Contacts, Routines and Settings
keep **More** selected and show a leading chevron back to that menu. Back on a
project, page or contact returns to its opener. A direct link without history
returns to Projects or Contacts.

Full-screen dialogs have a visible Close or Cancel control, except for required
steps such as initial workspace setup or mandatory authentication. Dismissing a
nested dialog leaves the screen beneath it open. Closing Focus returns to the
opener and leaves the timer running. With no opener, Focus returns to Today
and task details return to Tasks.

Wider windows use a hamburger menu with an overlay drawer until 1,000 pixels, where
the drawer docks and can collapse to icons. When the height reaches 1.7 times
the width, a compact popover replaces either drawer. Quick switch and New task
remain visible outside the menu. Focus mode hides workspace navigation.

## Projects and priorities

Tasks is a standalone workspace destination for all tasks, including tasks with no
project and tasks in archived projects. It supports search, status/project/date
filters, priority/title/due-date/recent-update sorting, bulk project assignment,
and adding tasks to Today. Creating a task here requires no project. Routines has
its own workspace destination for reusable stacks and daily routine preferences.

Projects are optional collections of tasks and open at their task list. The same
catalog controls work within a project. The overview remains available for
completion progress, outstanding/overdue counts, the next seven days and tasks
without dates, plus name, purpose, color, target date and bookmarks. Task details
provide due-date editing. Project properties, bookmarks and due dates enrich the
bounded model/context preview.

Project sharing is future scope, not an implemented capability. Sharing will be
project-scoped; it must not implicitly expose unassigned tasks, personal Today
plans or the rest of an account. See the future sharing boundary in
[internals/interfaces.md](internals/interfaces.md#future-project-sharing-boundary).

Relative priority is judged in Conversation. Eisenhower writes the stored quadrant
field as four cells; importance writes High/Medium/Low/None; rank reorders the
session; card pick compares two tasks at a time, with x2 jumping further in the
order. Approved methods are an account preference and appear as slash commands.
Finished cards remain in the thread as a small visual of where those tasks landed.
Every task has a cover: a private upload or HTTPS image URL, an Open Graph or site icon from a
link in the title or notes, Gravatar from an email, the project's image, or a
generated tile. Existing matrix
URLs still redirect to Today. Historical quadrant/order data remains readable. The
unlinked triage screen is not the Eisenhower method.

## Phone notifications

Open **More → Settings → Notifications** on iOS or Android. Switch on just
the reminders you want. The first switch asks for phone permission. Each
choice saves immediately for this workspace on this device. If notifications
are blocked, open phone settings to allow them, then check the switches again.

- **Morning review** opens Today at your local review time. Finish early to
  skip that day’s alert. **Change morning review time** takes you to the time
  field. The prompt inside Today has its own switch.
- **Focus timers** opens Focus when a work period or break runs out. Pausing or
  finishing cancels the reminder. Extending moves it. You stay in control of
  when to stop, even if an alert arrives late.
- **Waiting for** opens outstanding contact expectations. A reminder due at
  the same time as morning review shares one notification that opens Today.

Reminders run locally and work offline. They leave task titles, names and notes
off the lock screen. Yatma refreshes the next two weeks of reviews and up to
32 upcoming contact times when you open the app or change the plan. Reopen the
app after travel to update the schedule for the device’s new time zone.
Web stays in-app. These switches do not subscribe you to server messages.

## Contacts and expectations

Open **Contacts** (under **More** on a phone) or choose **Overview → Add contact**
in a project. A person can stand alone or belong to several projects. Link an
existing contact to keep one history. On the profile, choose a project to see
its notes and expectations, or **All** to include personal entries and other
projects. Choose **Unassigned** when a note applies to the person generally.

Use **Add expectation** for something someone else owes you, such as a fence
quote from Sam. A due date is optional. **Contacts → Waiting for** lists open
expectations in due-date order, with undated items last. Home highlights those
due today or overdue outside archived projects. They take no time in Today and
don't affect task progress. Choose **Mark received** when the quote arrives.
You can reopen it or edit the date if plans change.

For a [phone reminder](#phone-notifications), turn on **Waiting for** in
Notifications. Choose a local reminder time on a dated expectation or leave
it blank to use the morning review time. Simultaneous alerts are grouped.
Today and **Waiting for** still work with alerts off.

With Gmail connected, saved addresses match incoming mail automatically.
A reply could be about something else, so it leaves expectations open.
Use **Add sender to contacts** on project mail to start with the address
and project filled in. The person's **All** view shows matching cached mail
across the workspace. A project view shows only mail matching its own rules.

## Local-first and sync

- On iPhone, choose an empty folder in Files for Markdown tasks and projects. Keep it private and use one device at a time. Chat history and settings stay in the app. Task management works offline. AI replies need a connection.
- One Cloudflare Worker plus one Durable Object per user (`UserSpace`) owns that user’s log, runs the agent, and schedules curation.
- Typed HTTPS endpoints handle journal and turn operations alongside WebSocket RPC and streamed observations. Clerk handles app identity. The personal Worker verifies a paired device credential before forwarding requests to the owner’s `UserSpace`.

## Scheduling and importance

Task detail has a Priority dropdown (High, Medium, Low, No priority). Scheduled date
means when to work; Due date is an optional actual deadline. Today sets the local
calendar date, This week sets Sunday, Next week sets the following Monday, and
Later clears the schedule. Exact scheduled dates are editable. Scheduling a task for today automatically includes it in the Today stack. Schedule
changes never change a deadline.
Existing due dates retain their meaning; no deadline is silently migrated.

The Tasks catalog filters schedules by Today/This week/Next week/Later and sorts
by scheduled date independently of deadline. Priority sorting puts overdue/today
deadlines first, then importance, deadline, schedule and manual order. Today
retains explicit drag ordering. Place and Mental mode are removed from task UI
and planning context; old stored fields remain readable for compatibility.

Add to Today commits the task's scheduled date to today together with its daily
entry. The same button becomes Unschedule from Today. Clearing the schedule (or
moving it away from today) removes pending Today entries and closes active work
without deleting recorded intervals, task history or the deadline. Due date has
no quick-select buttons in task detail; the scheduled-date input has a clear action.

Today task membership is derived from `scheduledDate`. Daily entries retain only
execution details (position, allocation and intervals); their task membership is
reconciled by the shared planner. Tasks scheduled before a day is opened appear
when it is opened. Clearing/moving the date removes pending entries, while
rescheduling revives their saved execution state. Activities/routines still have
their own daily entries. Existing unscheduled pending task entries are removed
when their day is reconciled, retaining history and recorded work.


### Saved skills

Settings lists the built-in `create-skill` instruction and every saved skill, with
controls to add, edit, and delete. `/create-skill` starts a chat interview that
asks only for missing context and reads back the exact draft before saving.
Names are unique lowercase letters, digits, and hyphens, capped at 64 characters;
`create-skill` is reserved. Descriptions are capped at 120 characters and bodies
at 1,000. There is no skill-count cap. Every saved skill is included in full on
each chat turn, outside the ordinary workspace-context budget.

The built-in authoring instruction uses concise third-person descriptions with
explicit triggers and imperative bodies, preserves the person's wording, and
requests an example when an output shape needs one. This follows the
[skill-authoring guidance](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices).
Skill writes use the replicated event journal and support batch undo. Saving a
skill requires agreement in the model instructions; it is not a separate UI
approval protocol.


### Image storage setup

After signing in to the hosted app, the user opens **Settings → Account → Set up
cloud storage**. Cloudflare deploys the personal Worker, private R2 bucket and
Durable Object in the user’s own account. Task and project details offer an image picker for JPEG, PNG, and WebP,
up to 2 MiB. Uploads require a connected backend and attach only after storage
succeeds. Reads require the same account's authentication. Built-in covers need
no cloud storage. See [setup and verification limits](development/cloudflare-images.md).

## Task field guide

In Tasks, the circle completes a task. Choose **Select** to show square checkboxes for bulk actions. Clear the selection to leave that mode. Open a row to edit it. **Set a follow-up** offers a reminder to check for a reply. Expand **Cover options** to change its image. Edit the title and description, then leave the field to save. Add todo creates a checklist line within this task. Check it and reopen the task to verify it stayed checked. The task itself stays open. Use the status filter to find completed, cancelled or deleted tasks and reopen or restore them. Filters and sorting change the catalog view. Choose **Select** to show square checkboxes for bulk assignment. The circle completes a task. Clear filters to find an apparently missing row.

Priority expresses importance. An estimate is a starting amount of work. Today's allocation is the current allowance. Enter a valid calendar date and press Save for a deadline. Schedule separately, then defer from Today and confirm the deadline and logged work stayed put. Drag the handle to change the day order. Use More options for a manual break, or add a standalone activity at the bottom. Activities stay out of Tasks. Reopen Today to check the order. If a save fails, check the last committed state before retrying. Older tasks can have empty fields. A broken cover can fall back to a project image or generated tile. See [private image setup](#image-storage-setup).

## Project pages and history

Open Projects, choose a project, then use Overview for properties, bookmarks and archiving. Switch the project list to Archived to find it again. Tasks remain in the global catalog. Context shows the brief, pinned pages and a preview of the bounded model input. Handbook lists existing pages. Connected curation or an agent writing a page supplies the content. A new project can have neither a brief nor pages.

Open an existing page, edit a nonblank title and Markdown, save and reopen. Cancel discards a draft. Correct validation errors or retry a failed write while the draft remains open. Pin a page to include it in context. Restore records a new change from an earlier version. Ask about this opens a draft referencing that page. If it is missing, check the project and sync state before editing.

## Review and Gmail

After a connected Gmail check, Morning review shows a count of new matching updates for each
project. Open an update to read the matching messages in project Context and follow the original
email link. The check itself leaves tasks and the day plan alone.

In Conversation, open Needs review. Reading, dismissing, deferring and choosing Today have different effects. Give a reason and, for Later or Waiting, an optional revisit date. Choose Today explicitly to schedule the linked task or create one from the item. Check Today and the receipt, then use Undo to reverse the decision. If the item changed, review the latest version before choosing again. Stored items are available offline.

In Review settings, choose a local time and timezone for invitations. Disable the invitation to pause it. An invitation alone leaves Today unchanged. For Gmail, connect the same signed-in account, complete the callback, refresh status and import messages. Request additional pages manually. Disconnect stops future imports and keeps prior items. Retry incomplete revocation there. See the [Gmail checks](development/gmail.md).

## Settings and accounts

Theme changes appearance and accent. Reopen Settings to verify persistence. In AI chat, save, replace or remove a personal key. A connected account stores it encrypted on the Worker. Unsigned workspaces store a separate key on this device. Use a disposable browser profile for local testing. Personal deployments have no server key fallback. Check the displayed source before sending a request. Refresh usage shows the daily token budget for a connected account. Connection checks and usage reports appear only when connected. If either fails, check sign-in and connection before retrying.

In an unsigned workspace, save your personal OpenRouter key in **Settings → AI chat**. Chat sends messages, workspace context and requested tool results to OpenRouter.

In **Conversation** or **Capture**, try “Create a Garden project. Add a task to
measure the fence tomorrow. Remind me on Friday at 2 pm that Sam Green owes
me a quote.” Yatma can find or create Sam, link the contact to Garden, and
put the quote in **Waiting for**. You can also ask it to move a task between
projects, change the order of tasks, reschedule a reminder or mark it received.
The change card lets you undo the turn. Contact email addresses and Gmail
rules stay under your control. A reminder never sends a message to the contact.

**Usage today** shows the connected account’s daily token allowance. The prices
shown in the picker limit the rate per million tokens. To limit total spending,
set a budget on the [OpenRouter key](https://openrouter.ai/settings/keys).

In Conversation, start dictation and allow microphone access. Review the transcript before sending unless Auto-send after dictate is enabled. A denied request leaves typing available. Check the resulting task before retrying an interrupted command. A connected model turn can change several items. After a reload, Conversation shows the latest saved agent change and its reasons. Use Undo with a reason. One Undo covers the tool writes in that turn. Check the message for fields kept because of a later edit. Older development writes recorded as manual actions do not produce a recovered agent card. After a disconnect, look for the existing reply before submitting again.

In Routines, set an opening for future days or append it to Today. Append the same opening twice and check for one set of entries. Changing the template leaves historical days intact. Configure automatic breaks there too. On phones, **Manage notifications** opens [timer reminders](#phone-notifications). Timing works without permission and on web. A reminder never completes work. Pause, resume and change scenes independently in Focus. Check actual time in Today after leaving Focus.

## Export and deletion

**Export task history** in Settings writes one local journal event per line, including historical content. Check the file by parsing each line and finding a known task event. Treat exports as private even though stored provider credentials are separate. Download on web or share on native. If delivery fails, check file permissions and retry. Exports are snapshots with no automatic restore.

Sign out to leave an account. Delete account requires separate confirmation and a connection. It requests permanent removal of the synced journal, image uploads, stored key and account, including Gmail disconnection. After server success the client clears this account's local store and signs out. A failure may follow partial removal. Reconnect and retry deletion. Check other devices and independently saved exports separately. Only exercise this flow with disposable identities during [release checks](development/feature-verification.md#connected-checks).
