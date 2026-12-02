---
type: spec
id: chat-prioritisation
title: Judgement methods in conversation
status: draft
updated: 2026-12-02
summary: Asking to judge tasks against each other opens an approved method as a chat card instead of an interview.
tags:
  - yatma
  - chat-prioritisation
  - implementation-target
---

# Acceptance model

> These scenarios describe target behavior for in-thread prioritisation methods.
> Day planning interviews remain for choosing Today. Each scenario is an
> independent path; outputs are not cumulative deployment counts.

> `chat.message` envelopes remain `v: 1`. The `prioritise` fence lives in message
> text. `approvedPrioritisationMethods` is an optional field on
> `stackPreferences.updated`; older events omit it and mean every shipped method
> is approved.

System: Yatma chat prioritisation

Scenario: CP-01 Local Eisenhower opens without a model turn
Given the person has open tasks and Eisenhower is approved
When they send /eisenhower
Then a system message in the thread shows the four urgency/importance cells
And no agent turn starts
Output 1 open Eisenhower card and 0 model turns
Outcome the person can judge the list without leaving conversation
# Tasks: core-session, chat-ui

Scenario: CP-02 A placement writes the existing quadrant field
Given an open Eisenhower card includes an unsorted task
When the person places that task in Urgent and important
Then that task's stored quadrant is do
And the card shows it in that cell
Output 1 task.updated quadrant write
Outcome the board and the task stay in the same folded state
# Tasks: core-session, chat-ui

Scenario: CP-03 Done freezes counts from the baseline
Given an open Eisenhower card whose tasks have been placed
When the person taps Done
Then that message becomes a closed receipt with a visual summary of the board
And later quadrant edits do not rewrite those counts
Output 1 closed visual receipt
Outcome old cards stay a record of that session
# Tasks: core-session, chat-ui

Scenario: CP-04 A newer session freezes the earlier open card
Given an Eisenhower card is still open
When the person sends /cards
Then the Eisenhower message becomes a closed receipt
And a card-pick session opens
Output 1 closed receipt and 1 open card-pick
Outcome only one judgement card is live
# Tasks: core-session, chat-ui

Scenario: CP-05 The agent opens a method instead of interviewing
Given the person asked which tasks matter more
When the assistant replies
Then it calls open_prioritisation
And it does not ask about available time, appointments, metaphors, or deadlines
And it does not emit followups
Output 1 open_prioritisation call and 0 followup chips
Outcome judging a list is a tool, not a questionnaire
# Tasks: worker-prompt

Scenario: CP-06 An unapproved method stays on device
Given Eisenhower is not in the approved list
When the person sends /eisenhower
Then a needs-approval card is shown
And Approve and start writes the allow-list and opens Eisenhower
And the agent cannot open Eisenhower until it is approved
Output 1 needs-approval card, then 1 open Eisenhower card
Outcome the person chooses which methods they will use
# Tasks: core-session, chat-ui, worker-prompt

Scenario: CP-07 Card pick ranks by which matters more
Given an open card-pick session with at least two tasks
When the person taps the more important card
Then that task moves in the stored order
And x2 inserts it at the end of the remaining range
Output 1 position write per insertion
Outcome pairwise comparison can reorder the list
# Tasks: core-session, chat-ui

Scenario: CP-08 Compact cards fill the thread pane
Given the viewport is iPad mini portrait width or narrower
When an open judgement card is in the thread
Then it has no inner scroll
And its height fills the thread pane when scrolled into view
And a wider desktop pane still grows with the card in the thread
Output 1 viewport-filling compact card, 1 natural-height desktop card
Outcome the board is a thread page, not a nested scroller
# Tasks: chat-ui

Scenario: CP-09 Closed receipts stay a visual record
Given a closed Eisenhower card with snapshotted items
When later edits change those tasks
Then the receipt still shows the board from close time
And each chip has a cover from the task image, a link, Gravatar, the project, or a generated tile
Output 1 frozen visual receipt
Outcome old cards remain a picture of that session
# Tasks: core-session, chat-ui
