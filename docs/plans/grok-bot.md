---
type: plan
id: plans-grok-bot
title: Delegate a Yatma task to Grok Bot
status: mixed
summary: Scoped Grok Bot handoff design with desktop webhook evidence and pending native acceptance.
tags:
  - yatma
  - grok-bot
  - hosted-agents
---

# Delegate a Yatma task to Grok Bot

Planned 2026-12-15 · Desktop webhook smoke test passed · Native verification pending

On 2026-12-15, a direct HTTPS POST from macOS to the disposable Grok Bot
routine returned HTTP 200. The Bot chat showed the synthetic request marker
after the run finished. This verifies the basic handoff. T1 still needs
installed iOS and Android transport checks, failure cases, and verification
of header handling and usage.

## Outcome and scope

Someone with Grok Bot access can connect one of their routines in **Settings → Conversation → Connected agents**. From a task, they can review the details to share, add an instruction and tap **Send to Grok Bot**. The routine can finish after they close Yatma and post its reply in Grok Bot chat. An example request is “Compare two ways to tackle this task and suggest the first step.”

The first delivery is an opt-in iOS and Android alpha using one task and one routine per local workspace. It uses the person's Grok Bot allowance. Yatma's everyday OpenRouter chat remains restricted to Solar Mini 4.5 and GPT‑4o mini. The first delivery excludes automatic dispatch, web credential storage, workspace-wide access, result import and task edits from Grok Bot.

## Reconnecting after a handoff

Start with one full loop. Open the task “Choose a venue for the workshop,” tap **Delegate to Grok Bot**, and preview the title and instruction “Find three options near the station and give me a comparison.” After the send, the task shows a handoff with the time, destination and **Open in Grok Bot**. Close Yatma, reopen it later, and use the handoff to return to the same Bot. The result and any follow-up questions live in the Bot conversation. For the first acceptance test, use a synthetic task and instruction.

The Bot's cloud computer and conversation persist across visits. The documented deep link targets a Bot. Verify that it opens the intended Bot from both native builds, with a manual path to the Bot if the app or link is unavailable. Treat the request ID as a way to match a reply, since the webhook has no verified per-run conversation link or results API. A second webhook send starts another request. Continue the conversation in Grok Bot for a follow-up that should build on the same answer. [Grok Bot FAQ](https://docs.grok.com/grok-bot/faq), [deep links](https://docs.grok.com/grok-bot/deep-links), [webhooks](https://docs.grok.com/grok-bot/routine-triggers#webhooks)

Keep only a private local receipt with the task reference, request ID, time, Bot destination and last known delivery state. Yatma can show **Request accepted**, **Rejected** or **Delivery unknown** after a restart. A lost response or interrupted send stays unknown until the user checks the Bot conversation. Grok Bot's run history is the source for whether a run succeeded or failed. Keep the receipt out of the shared workspace folder and task history, and clear it with the local workspace's private data. [Grok Bot routine history](https://docs.grok.com/grok-bot/skills-routines-and-automations)

## Current state

- [SettingsLayout](../../apps/mobile/src/features/settings/SettingsLayout.tsx) already supplies a desktop sidebar, a compact menu and an addressable section. [SettingsScreen](../../apps/mobile/src/features/settings/SettingsScreen.tsx) provides the panel content. [TaskSheet](../../apps/mobile/src/features/task/TaskSheet.tsx) already resolves a task from the active local workspace and offers **Discuss task**.
- The [local workspace plan](local-tasks-durable-agents.md#agent-boundary-and-data-lifetime) keeps task data and mutations on the device. Hosted task replication and legacy Worker agent routes were retired. OpenRouter model policy enforces the two-model allowlist independently of agent setup.
- The app already uses Expo SecureStore for a [device-only workspace credential](../../apps/mobile/src/features/auth/workspaceKey.ts). The [Gmail integration](../development/gmail.md) calls Gmail MCP for mailbox reads. Grok Bot routine setup uses a webhook issued in Grok Bot for that routine. A future MCP connection would let Grok Bot call selected Yatma tools in the other direction.
- [Connected agents](../../apps/mobile/src/features/settings/ConnectedAgentsSettings.tsx) currently offers a generic **Open Grok Bot** deep link. It sends no task data and has no routine credential, task handoff receipt or way to retrieve Grok Bot results.

## Proposed approach

Ask the user to create a dedicated Grok Bot routine with a webhook trigger and copy its URL and key from the routine details. Start with a routine that replies in its Bot chat and asks before using external tools. Grok Bot documents an authenticated POST with optional JSON. HTTP 200 acknowledges receipt, and routine filters can still prevent a run. Grok Bot can continue working after the phone closes. Grok Build's partner OAuth scopes exclude **Use Grok Bot**. [Routine triggers](https://docs.grok.com/grok-bot/routine-triggers#webhooks), [Grok Bot FAQ](https://docs.grok.com/grok-bot/faq), [OAuth scopes](https://docs.grok.com/build/agents-window/security/oauth-applications)

1. **Connect.** Add a Grok Bot panel in the existing Settings section navigation. Pair the routine and capture the matching Bot link through **Share → Copy link** so a receipt can reopen that Bot even if the user's primary Bot changes. Show setup steps, saved-on-device status, replace and disconnect. Saving credentials checks their format locally. The first explicit send tests the connection. Explain that spending beyond the included allowance depends on their Grok account settings. [Grok Bot deep links](https://docs.grok.com/grok-bot/deep-links), [usage and spending controls](https://docs.grok.com/grok-bot/faq#how-do-i-stop-charges-after-my-weekly-usage-runs-out)
2. **Send.** Add **Delegate to Grok Bot** to TaskSheet when a routine is configured. Show the exact task title and user instruction before the user taps **Send to Grok Bot**. Include only those fields and a random request ID for support and matching in chat. Exclude task IDs, notes, attachments, file paths, prior conversations, Gmail data and workspace credentials. Set and test an app-side size limit in T1. If the task or workspace changes during review, rebuild the preview before allowing a send. State in the preview that Grok Bot can retain what the user sends. [Grok Bot data and privacy](https://docs.grok.com/grok-bot/security/data-and-privacy)
3. **Find the result.** On the task, show the saved handoff and a way back to the routine's Bot chat. Show **Request accepted** after HTTP 200. A timeout or interrupted request is **Delivery unknown**. Prompt the user to check the chat before choosing to send again. Disconnect clears this device's connection. Pausing the routine and managing past data happen in Grok Bot. [Manage routines](https://docs.grok.com/grok-bot/skills-routines-and-automations), [Grok Bot data and privacy](https://docs.grok.com/grok-bot/security/data-and-privacy)

A deep link is the simpler option if the webhook cannot pass the native acceptance checks. It opens an installed, signed-in Grok Bot app with a draft and leaves Send to the user. Start with generic text in the link so that task details stay out of URLs. It can also give web users a handoff without saving a key in the browser. Confirm installed-app behavior and a fallback before exposing it. [Grok Bot deep links](https://docs.grok.com/grok-bot/deep-links)

## Interfaces

| Boundary | Proposed home and contract |
| --- | --- |
| Settings → local credential storage | A mobile application module stores one verified endpoint and routine key per active local workspace in SecureStore. Return status to UI after the save succeeds. Mask entry, avoid echoing the key on reopen, clear it on disconnect or explicit local account wipe and fence reads and sends across account switches. A missing, inaccessible or stale binding requires reconnecting. Use the existing native storage pattern and check iOS reinstall behavior. [Expo SDK 58 SecureStore](https://docs.expo.dev/versions/v58.0.0/sdk/securestore/) |
| TaskSheet → delegation operation | UI passes the approved title and instruction for the current workspace and task. The operation checks that the selection, preview and binding are current and returns sending, accepted, rejected or delivery unknown. Keep preview data in memory and avoid adding task events or a retry queue. |
| Delegation operation → private workspace storage | Record the receipt under the originating workspace before sending so an app restart can recover it. A receipt left in flight becomes delivery unknown. Reopening a task reads its receipts without starting work or exposing receipts from another workspace. Store the Bot destination separately from the webhook credential. |
| Mobile transport → Grok Bot routine | Provider-specific mobile adapter sends typed JSON and the routine bearer key directly over HTTPS. Confirm the provider's current endpoint shape and restrict it to verified origins and paths. Reject redirects before forwarding the key or body. Map status to local feedback and omit raw response bodies, URLs and credentials from logs and error telemetry. Permit one POST per confirmation with no automatic retry. The random request ID provides correlation and has no assumed deduplication guarantee. |

The adapter isolates Grok Bot's acknowledgement and credential format. This delivery needs no shared agent facade, new never-rest contract or Worker route. Its acknowledged handoff also leaves the broader durable-agent requirements for retrieval, cancellation and reconciliation open.

## Tasks and acceptance evidence

- [ ] **T1 · Prove the provider boundary.** No prerequisites. Use a disposable Bot, a minimal native test harness and synthetic content. Record the webhook URL shape, JSON size and encoding, accepted and filtered requests, and behavior with a bad key and a paused routine. On installed iOS and Android builds, prove direct HTTPS and rejection of redirects before credentials or content reach a second origin. Check that the bearer key stays out of the routine context and chat. Confirm where the reply appears after closing the client, what the user can stop or delete from Grok Bot, and where usage is recorded. Keep evidence free of keys, live webhook URLs and personal data. If the webhook exposes its key or the test cannot demonstrate safe transport and reliable handoff, evaluate the deep link for the alpha.
- [ ] **T2 · Add connection settings.** Depends on T1. Extend `SettingsLayout.tsx` and `SettingsScreen.tsx` and add a native credential adapter under `apps/mobile/src/application`. Verify invalid URL rejection, masked input, error recovery, replace and disconnect, account switch and data wipe. Verify the sidebar and compact menu, and keep web from offering a save-key form.
- [ ] **T3 · Add task delegation.** Depends on T1 and T2. Add the TaskSheet entry point, preview, private receipt and provider transport under `apps/mobile/src/sync`. Focused tests verify only approved fields leave the app, repeated taps submit once, an account switch discards stale UI results, and timeout/offline handling never queues another request. Verify the receipt survives restart, routes to the chosen Bot even if the default Bot changes, and leaves the existing **Discuss task** path usable.
- [ ] **T4 · Verify and document the alpha.** Depends on T2 and T3. Run focused tests, mobile typecheck and package boundary checks. On iOS and Android, connect a test routine, send from TaskSheet, close Yatma after acknowledgement, then reopen the task and use the saved handoff to find the matching reply and ask a follow-up in Grok Bot chat. Verify the local task files and history contain no dispatch writes. Exercise disconnect and pause, confirm regular task editing works offline, and add short setup and usage instructions. Release the action only on platforms that pass the device checks.

## Basic risk assessment

| Risk | Likelihood | Impact | Mitigation and task | Remaining concern |
| --- | --- | --- | --- | --- |
| A wrong endpoint or redirect receives the key and task details | Medium until native transport is proved | High | Verify the provider endpoint and redirect behavior in T1, enforce it in T2 and T3, and keep secrets out of telemetry | Provider endpoints can change. Fail closed and update the allowlist when verified. |
| A routine filters or rejects a request, or a connection drops after receipt | Medium on mobile networks or edited routines | Medium | T1 tests filtered and paused routines. T3 labels acknowledgement and uncertainty accurately, suppresses repeated taps and avoids automatic retries | A manual retry can still create a duplicate. Check Bot chat first. |
| Bot history retains sensitive task text or the routine acts through a connected tool | Medium on accounts with existing history or tools | High | T1 tests a dedicated routine with synthetic data. T2 explains provider controls and T3 previews the minimum data. Suggest using a dedicated Bot and reviewing its tool approvals. [Grok Bot approval rules](https://docs.grok.com/grok-bot/approvals-security-and-privacy) | Grok Bot controls provider retention and may use resources available to it. Routine wording alone cannot enforce those limits. |
| A user consumes paid Grok usage on routine runs | Medium where additional usage is enabled | Medium | T2 links provider spending controls. T3 requires an explicit send each time. T4 documents where to check usage. | Grok Bot chooses the model and meters the work. Yatma's OpenRouter price guard applies only to OpenRouter chat. |

## Follow-on decisions

T1 is the only gate before webhook implementation. The one-task entry point is a scope choice that avoids adding batch selection just to prove the handoff. A later release can add sharing from Morning Review, once the same preview can show a bounded selection clearly.

**First automatic return.** Try a single completion receipt with an opaque request ID and outcome, with the reply still in Grok Bot. Grok Bot documents remote MCP with Streamable HTTP and OAuth. Use a disposable routine to test whether it can call a narrowly scoped return tool while the phone is closed. Verify that reopening Yatma shows the result on the right handoff and that expired, mismatched or replayed receipts cannot update other work. The existing [in-process workspace MCP](../../apps/mobile/src/sync/workspaceMcp.ts) binds tools to a live local chat turn and includes writes. Keep the proposed remote return tool separate from it. [Grok Bot MCP support](https://docs.grok.com/grok-bot/mcp)

**Results and proposed edits in Yatma.** Once the completion round trip works, decide whether to return a short result or a structured proposal and how it can wait safely for the device under the [workspace data lifetime rules](local-tasks-durable-agents.md#agent-boundary-and-data-lifetime). Require device-side revision checks and the local writer for any applied proposal. Recurring work also needs a defined data source for when the phone is offline.

## Sources

Consulted 2026-12-15.

- Grok Bot [triggers](https://docs.grok.com/grok-bot/routine-triggers), [routines](https://docs.grok.com/grok-bot/skills-routines-and-automations), [FAQ](https://docs.grok.com/grok-bot/faq), [data and privacy](https://docs.grok.com/grok-bot/security/data-and-privacy) and [approval rules](https://docs.grok.com/grok-bot/approvals-security-and-privacy) inform delivery, usage, retention and tool access.
- Grok Bot [deep links](https://docs.grok.com/grok-bot/deep-links), [MCP support](https://docs.grok.com/grok-bot/mcp) and Grok Build [OAuth applications](https://docs.grok.com/build/agents-window/security/oauth-applications) define the alternative handoff and auth boundaries.
- [Expo SDK 58 SecureStore](https://docs.expo.dev/versions/v58.0.0/sdk/securestore/) documents native storage and uninstall behavior. The [GOV.UK Service Manual](https://www.gov.uk/service-manual/agile-delivery/writing-user-stories) informs the observable acceptance criteria.
