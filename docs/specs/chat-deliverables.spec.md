---
type: spec
id: chat-deliverables
title: Copy and file cards in conversation
status: draft
updated: 2026-12-02
summary: Assistant replies attach copy-ready text or a shareable text file so the person can take the next action without leaving the conversation.
sources:
  - title: Gurki v0.1 language specification
    url: https://gurki.nz/spec
tags:
  - yatma
  - chat-deliverables
  - implementation-target
---

# Acceptance model

> These scenarios describe target behavior for copy cards and text-file cards in
> Conversation. Images are unsupported. Saving a snapshot into a handbook page
> is a later explicit action. Each scenario is an independent path; outputs are
> not cumulative deployment counts.
>
> Local implementation is in core schemas/tools, the Worker turn, and conversation
> cards. A passing fixture verifies its tested boundary, not native clipboard,
> share-sheet, or connected-model behavior. The private-alpha plan remains the
> delivery record.

> `chat.message` envelopes remain `v: 1`. Optional `deliverables` on that
> event require reader capability **6** (`SYNC_EVENT_SCHEMA_VERSION`). Older
> messages omit the field and still fold.

System: Yatma chat deliverables

Scenario: CD-01 Copy puts the card text on the clipboard
Given the person asked for wording to paste into an email
When the assistant presents a copy card
Then the card shows a title and the exact pasteable text
And Copy places that same text on the clipboard
And the spoken reply stays short and does not repeat the full body
Output 1 copy card and 1 clipboard write of the card text
Outcome the person can paste the words where they need them
# Tasks: schema-tool, chat-ui

Scenario: CD-02 A file card opens and shares as text
Given the person asked for a report as a file
When the assistant presents a file card with a markdown or plain-text filename
Then the card shows the title, filename, and a short excerpt
And Open shows the full text in a read-only reader
And Share writes a temp text file and opens the system share sheet
Output 1 file card with Open and Share actions
Outcome the person can keep or hand on the report as a text file
# Tasks: schema-tool, chat-ui

Scenario: CD-03 A one-off report is not written as a page
Given the person asked for a weekly report
When the assistant presents that report as a file card
Then no handbook or brief page is created
And the report body lives on the assistant message
Output 1 file deliverable and 0 page writes
Outcome curated pages stay separate from one-off snapshots
# Tasks: worker-prompt

Scenario: CD-04 Image requests are declined
Given the person asked for an image
When the assistant replies
Then no image is created or attached
And the reply states that images are unsupported
Output 0 image attachments
Outcome the conversation stays on text the person can copy or share
# Tasks: worker-prompt

Scenario: CD-05 A legacy message without deliverables still renders
Given an earlier assistant message was saved without a deliverables field
When the conversation is opened
Then the original reply text is visible
And no copy or file card is shown for that message
Output 1 ordinary rendered reply
Outcome older threads remain readable after the card format arrives
# Tasks: schema-tool, chat-ui
