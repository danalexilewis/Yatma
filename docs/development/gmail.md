---
type: guide
id: development-gmail
title: "Gmail project context"
status: reference
summary: "Configure Gmail project access and verify intake and task update linkage."
tags:
  - yatma
  - gmail
  - review
---

# Gmail project context

Yatma connects one Google mailbox per local workspace. Open **Settings → Gmail → Sign in with Google**, then open **Projects → a project → Context**. You can also start sign-in from the project. This connection is independent of the Yatma account.

Add an exact sender address, an exact sender domain, or a subject phrase. A match on any rule qualifies. For example, `sam@example.org` matches that sender, `example.org` includes other senders at that domain, and `garden delivery` matches a subject like “Re: Garden delivery”. A subdomain needs its own rule. Matching ignores case. Archiving a project pauses its rules. Projects can share a match.

A contact can have up to ten exact sender addresses. Save them in **Contacts** or choose **Add sender to contacts** on a project message. A new address reuses cached matches immediately and joins the next Gmail search, even without a project. Plus-addresses remain distinct. If two offline edits give one address to different people, resolve the duplicate before Yatma attributes mail to either person.

Linking someone to a project does not make every message from them relevant to that project. Only its rules select excerpts for the project context and the project filter on a contact. Removing a project rule leaves matching mail on the contact, and removing a contact leaves matching project mail. Contact addresses, notes and expectations are part of workspace history. Excerpts stay in the local Gmail cache.

Home links to projects and contacts with new mail from the latest check. Context displays excerpts, links to Gmail, and the five newest matching excerpts in the project context preview, subject to the existing token budget. The global conversation receives no automatic mailbox feed. This flow creates no tasks, review items or chat messages. Existing task-linked review records are independent.

## Configure a development build

1. Follow [Google's Gmail MCP setup](https://developers.google.com/workspace/gmail/api/guides/configure-mcp-server). Enable the Gmail API and Gmail MCP API in the same Google Cloud project. Configure consent for the intended accounts, add test users when applicable, and select **Use this client for an AI-powered agent** on each dedicated OAuth client. The app requests `https://www.googleapis.com/auth/gmail.readonly` and Google account identity. The Gmail scope allows mailbox-wide reads. Project rules and saved contact addresses narrow what Yatma searches and keeps.
2. Use public client IDs in the Expo build environment. The local template is [apps/mobile/.env.example](../../apps/mobile/.env.example). Keep client secrets out of the app.
   - **iOS** — Create an iOS client for bundle ID `com.yatma.app`. Set `EXPO_PUBLIC_GMAIL_IOS_CLIENT_ID`. Expo registers the reversed client ID as a URL scheme.
   - **Android** — Register an Android client for package `com.yatma.app` and the signing certificate SHA-1 for the installed build. Register each signing certificate you use. Google Play services resolves the native client from this identity.
   - **Web** — Create a web client, register the exact app origin including any development port under Authorized JavaScript origins and set `EXPO_PUBLIC_GMAIL_WEB_CLIENT_ID`. Yatma uses the [Google Identity Services popup token flow](https://developers.google.com/identity/oauth2/web/guides/use-token-model).
3. Restart Metro after changing the public IDs. Rebuild the native app with the Google Sign-In and background task modules. Use a development build or release build on a device for native testing. The retired Worker callback and its environment variables are unnecessary for this connection.

## Checks and storage

- Connecting with rules or adding a new rule checks the last 24 hours and covers any longer gap since the last successful check. Subsequent checks start five minutes before that checkpoint. Message IDs deduplicate overlapping searches. Without active project rules or contact addresses, there is no mailbox request.
- The morning check uses the device's local **Morning review** time, initially 08:00. The review invitation switch controls invitations independently. Native builds request periodic [Expo background execution](https://docs.expo.dev/versions/latest/sdk/background-task/) with a 60-minute minimum interval. The OS chooses when to run it. Opening the app catches up after a delayed check. **Check Gmail now** runs a manual check.
- Native sign-in uses the platform SDK for silent renewal. A background wake can refresh only the workspace and connection identified in device secure storage. On web, a foreground tab checks while its in-memory Google token is valid. After reload or expiry, sign in again. A closed web tab cannot run a check.
- The client calls Google's read-only [search_threads](https://developers.google.com/workspace/gmail/api/reference/mcp/tools_list/search_threads), [get_thread](https://developers.google.com/workspace/gmail/api/reference/mcp/tools_list/get_thread) and [get_message](https://developers.google.com/workspace/gmail/api/reference/mcp/tools_list/get_message) tools at `https://gmailmcp.googleapis.com/mcp/v1self`. Gmail can omit protected content. Search responses include thread metadata and snippets. Yatma checks individual headers before requesting any matching plain text and ignores sent mail, drafts, spam and trash. It makes no attachment downloads or mailbox changes.
- A project supports 50 rules. These live in project Markdown and in the project update history. Anyone with the linked project file can see and edit them. Private local workspace metadata stores the connected address, checkpoint, message IDs, headers, Gmail links and up to 200 recent excerpts of at most 500 characters each. Bodies and credentials stay out of the project files and event export. A failure leaves the prior checkpoint in place.
- Removing a rule or contact address removes excerpts once no active project or contact matches them. **Disconnect Gmail** clears the local connection and its excerpts, and keeps contacts and project rules. To revoke Google's grant as well, use [Google Account connections](https://myaccount.google.com/connections).

## Verification

Automated tests use simulated responses. Run `pnpm test` and `pnpm test:web e2e/web/project-mail.spec.ts`. Exporting the app bundles checks packaging. A real account and physical phones are still needed to verify consent, Google policy, token renewal and OS scheduling.

With a test mailbox, confirm that a matching incoming message and an unrelated reply in the same thread produce just one excerpt. Verify the source link, check again for duplicates, and confirm that Tasks and Needs review remain unchanged. Set a morning time, background the device, and confirm either a background check or a catch-up on return. Remove the rule, switch workspaces and disconnect. Confirm cleared mail stays absent after reopening the workspace.

## Historical Worker integration

The remaining sections describe the previous hosted review importer for maintainers. The current Worker returns HTTP 410 for the legacy workspace endpoints. These instructions apply only to historical builds that served them.

### Gmail configuration

1. In a Google Cloud project, enable the Gmail API and configure the OAuth consent
   screen. During testing, add the intended Google accounts as test users.
2. Create an OAuth **Web application** client. Register the exact deployed app URL
   ending in `/gmail-callback` as an authorized redirect URI, for example
   `https://app.example.com/gmail-callback`. This is an app route; it is not a
   Worker API callback. The signed-in app submits the returned code/state to the
   authenticated Worker completion operation.
3. Configure the Worker deployment with:

   | Variable | Value |
   | --- | --- |
   | `GMAIL_CLIENT_ID` | Google OAuth web client ID |
   | `GMAIL_CLIENT_SECRET` | OAuth client secret, supplied as a deployment secret |
   | `GMAIL_REDIRECT_URI` | The exact registered app callback URL |
   | `GMAIL_MATCH_THREADS` | Optional. Set to `true` in a test environment to match replies on import. Defaults to off. |

   Existing app configuration must point at that Worker and use its existing
   authenticated session. Keep the secret out of Expo public environment
   variables, source control, and browser code. Without the three OAuth values the
   status endpoint reports Gmail as unconfigured.
4. Open Conversation's integration controls, choose Connect Gmail, grant access,
   and finish connecting on the callback page while signed in to the same Yatma
   account. A connection request expires after ten minutes and can be consumed
   only once. Start again after denial or expiry.
5. Import inbox messages. Each request reads at most 20 messages and reports a
   continuation token for another page. Received items appear in Needs review;
   the user decides whether to create a task or add work to Today.

The requested scope is `https://www.googleapis.com/auth/gmail.readonly`.
The adapter reads inbox message identities, Subject/From metadata and snippets.
It does not change labels, mark mail read, send replies or write back decisions.
OAuth grants read access to the mailbox; the current product import is bounded
to inbox pages. Source links open the original mailbox/message. Reimporting a
message reuses mailbox address + message ID identity and compares decimal Gmail
history revisions; it preserves the user's review disposition.

Tokens live in the account's private `gmail_connection` Durable Object SQL table,
outside the shared event journal and sync/export payload. Pending authorization
uses a random state and PKCE verifier. Access tokens are short-lived local
variables; the server stores the refresh token. Provider content remains source
material and does not authorize model actions.

### Task updates on import

Use **Link to task** in Needs review to attach a message to existing open work.
**Choose Today** can also establish a link when it creates a task from mail.
A linked message appears in task details and adds a speech bubble to its Today
row in Conversation. Dismissing the item hides its update. Reading keeps it available.

The Worker records optional Gmail thread identity and internal message time on intake.
With matching enabled, each newly imported message can follow an earlier user link
in the same mailbox and thread. The Worker checks committed links during the write.
It skips dismissed anchors, automatic matches, agent links and undone links.
Conflicting tasks, missing metadata, deleted tasks and older messages go to Needs review.
Earlier imports without metadata require a newer source revision or a new anchor.
Disable the flag to stop matching future imports. Existing task links persist.

Before enabling matching in a shared environment, use a configured test mailbox.
Import and link a message, then import a later reply twice. Verify one new update
and the original source link on both clients. Check the same subject in a different
thread, conflicting links, disconnect during import and a mailbox switch. Verify
that only explicit scheduling changes Today.

### Disconnect and permission changes

Disconnect invalidates pending authorization/imports, calls Google's revocation
endpoint, then removes private credentials. If revocation fails, the connection
stays disabled with its token retained for a disconnect retry. Account deletion
must complete this cleanup before deleting local credential storage. Existing
imported items remain until the user's ordinary workspace/account deletion.

If permission is removed in Google Account settings, a later refresh/import can
fail. Disconnect and connect again to grant access. Do not retry imports endlessly
against unchanged revoked credentials. Changing Google accounts requires
Disconnect before Connect; source identity keeps each mailbox distinct.

### Scheduled reviews

Reviews are disabled until configured. Choose a local time and IANA timezone.
The Worker persists the preference and uses the existing Alchemy callback
scheduler, alongside idle curation. The callback publishes a durable thread
invitation without calling the model or adding daily work. A date-stable message
identity deduplicates retries. Missed dates coalesce into the current day. A
nonexistent spring DST time runs at the next available local minute; a repeated
fall DST time yields at most one invitation for that date.

Push notifications are not required for delivery. The journal carries the
invitation to clients when they next sync. Updating/pausing the schedule must
serialize with callback publication and account deletion.

### Real acceptance checklist

- Use a configured test Google account to connect and verify the callback route
  works with the application's real authentication/session on desktop and mobile.
- Import a page, follow a continuation page, then repeat the first page. Confirm
  no duplicate review items/tasks, visible provenance and no automatic Today
  changes. Confirm choosing an imported item creates the intended linked task.
- Disconnect, verify further imports fail, reconnect and verify existing source
  identity is reused. Revoke permission in Google settings and exercise recovery.
- Inspect responses and exported event history to confirm OAuth tokens are absent.
- Enable a near-future review, close clients, let the deployed callback run, then
  reopen and sync. Confirm one invitation and no automatic plan changes.
- Restart/evict the Durable Object around publication; verify retry/rearm, pause,
  timezone changes, account deletion and coexisting idle curation.

Local fake-provider and SQLite fixtures are evidence for the application policy,
not proof of Google's consent configuration, native callback routing or Cloudflare
alarm execution.

### Sources

Consulted 2026-11-11:

- [Google web-server OAuth](https://developers.google.com/identity/protocols/oauth2/web-server):
  authorization code flow, redirect registration, offline access and revocation.
- [Gmail messages.list](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/list):
  inbox filtering and bounded page tokens.
- [Gmail messages.get](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/get):
  metadata headers and message identity.
- Pinned Alchemy `2.0.0-beta.80` source, `Cloudflare/Workers/AlarmCallback.ts`:
  initialization registration, persistent callback IDs/versions, shared alarm
  reconciliation and retry behavior.
