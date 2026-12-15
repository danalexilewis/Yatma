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
  with Copy, Open, or Share. Images stay out of scope.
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
  appear as blocks inside replies, with no separate expanding task region or
  sticky priority summary. Earlier task lists in the thread open as a compact
  count row you can expand; the latest list stays expanded. Consecutive list
  receipts merge into one deduped list. Existing conversation messages remain
  accessible.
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
  `/list` lists every open task locally, including offline. `/eisenhower`, `/importance`,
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

## Copy and files from chat

Local implementation delivered; native share-sheet, clipboard, and connected-model
acceptance remain pending. See the
[Gurki acceptance model](specs/chat-deliverables.spec.md).

When someone asks for words to paste, or for a report they will keep or send, the
spoken reply stays short. The usable result is a card under that message.

- **Copy.** An email, message, or blurb appears as a card with the exact text
  and a Copy action. What is on the card is what lands on the clipboard.
- **File.** A report or document appears as a card with a `.md` or `.txt`
  filename, a short excerpt, Open, and Share. Open is a read-only reader using
  the same quiet markdown treatment as chat. Share writes a temp text file and
  opens the system share sheet. Where sharing is unavailable, Copy remains.
- Snapshots belong to that turn. They do not become tasks or handbook pages.
  Images are declined. Mail, Slack, and other integrations can come later.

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
honors reduced motion. Workspace navigation uses bottom tabs through 768 logical pixels. Wider
windows use a hamburger menu with an overlay drawer until 1,000 pixels, where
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

## Local-first and sync

- The phone keeps an append-only event log in `expo-sqlite`. Task management works offline; chat needs a connection.
- One Cloudflare Worker plus one Durable Object per user (`UserSpace`) owns that user’s log, runs the agent, and schedules curation.
- Transport is Effect RPC over a hibernating WebSocket. The Worker checks the Clerk token on connect, then forwards to the user’s `UserSpace`.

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

The owner deploys Yatma into their own Cloudflare account. Settings explains how
to enable R2 Object Storage; deployment provisions the private bucket and Durable
Object. Task and project details offer an image picker for JPEG, PNG, and WebP,
up to 2 MiB. Uploads require a connected backend and attach only after storage
succeeds. Reads require the same account's authentication. Built-in covers need
no cloud storage. See [setup and verification limits](development/cloudflare-images.md).
