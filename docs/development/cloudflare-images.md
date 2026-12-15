---
type: guide
id: development-cloudflare-images
title: "Personal Cloudflare setup"
status: reference
summary: "Configure personal Cloudflare image storage and inspect setup failures."
tags:
  - yatma
  - cloudflare
  - images
---

# Personal Cloudflare setup

Yatma provides one App Store app, one web app and Clerk sign-in. Your tasks,
conversations and uploads live on your devices and in your own Cloudflare
account. Signing in by itself doesn’t upload your workspace. Local tasks and
focus mode work without setup. Tasks created while signed out stay separate.

Your Cloudflare Worker runs the agent. After it receives a request it can keep
working when your phone disconnects. Reconnect to sync results. Cloudflare
[encrypts Durable Object data in transit and at rest](https://developers.cloudflare.com/durable-objects/reference/data-security/).
Thank you, Cloudflare, for the generous free tier. Check the
[Workers](https://developers.cloudflare.com/workers/platform/pricing/),
[Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/)
and [R2](https://developers.cloudflare.com/r2/pricing/) allowances. OpenRouter
processes your model requests and bills you separately.

## Connect your workspace

1. Open **Set up cloud storage** from your first conversation or **Settings → Account**.
   Sign in or create your Yatma account.
2. Follow the link to [enable R2](https://developers.cloudflare.com/r2/get-started/)
   in your own Cloudflare account. Cloudflare may ask for billing details.
   Leave public bucket access off.
3. Choose **Copy private setup code**. Save the code in a password manager.
   Anyone with this code and the Worker URL can access your workspace. You
   need it to pair other devices. Yatma cannot recover it.
4. Choose **Deploy to Cloudflare**. Cloudflare copies the template to your
   GitHub or GitLab account. Paste the code into the **YATMA_SETUP** secret.
   Keep the code out of public variables and repository files. Approve the
   Worker, SQLite Durable Object and private R2 bucket. Select **Deploy**.
5. Copy the new Worker’s HTTPS address from Cloudflare. Return to Yatma,
   enter the address and choose **Verify and connect**. Use the root address,
   such as `https://yatma-personal.your-account.workers.dev`.
6. Choose a model and explicitly save your [OpenRouter key](https://openrouter.ai/settings/keys).
   The Worker encrypts it in your account. Send a test message to check the key.
7. On another device, sign in with the same Yatma account. Select **Connect
   another device** and enter the saved code and the same Worker URL. This also
   works if you closed the app during deployment.

## Publisher setup

Configure Clerk once for the hosted site and native app. Enable passwordless
email codes for sign-up and sign-in, the required redirect origins and account
self-deletion. Enable Apple sign-in for iOS. Use the same
`EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` for both apps. Keep Clerk secrets out of
the Worker template and client.

Generate a standalone template from the repository root, replacing the sample
origin with the HTTPS origin that serves the web app.

```sh
YATMA_WEB_ORIGIN=https://app.example.com pnpm --filter @yatma/worker build:personal
```

Publish only `worker.js`, `wrangler.jsonc` and `.dev.vars.example` from
`apps/worker/dist/personal/` at the root of a public GitHub or GitLab repository.
The example declares the empty setup secret. Never publish local Wrangler
state, personal setup codes or environment files.
Set `EXPO_PUBLIC_WORKER_TEMPLATE_URL` to that repository’s HTTPS URL in both
app builds. Without it the app supports pairing an existing workspace only.
[Deploy to Cloudflare](https://developers.cloudflare.com/workers/platform/deploy-buttons/)
needs a self-contained repository. The app opens Cloudflare with the template
URL only. There is no publisher-side provisioning proxy or workspace registry.

### Trust and recovery

- The personal build fixes the deployment stage to `personal`. It ignores
  Clerk credentials, development tokens and server model keys. An unset or
  malformed setup secret leaves workspace operations inaccessible.
- Each setup code carries a Clerk user ID and two independent 256-bit random
  keys. The Worker uses one to authenticate devices and one for model-key
  encryption. A paired device retains only the access key and Worker origin
  in native secure storage or a non-extractable browser signing key in IndexedDB.
  The setup code goes through the clipboard. Treat it as a password.
- Each new session checks a fresh, origin-bound server proof before issuing
  short-lived client credentials. The client sends no Clerk token to a user
  Worker. A device with the access key can authenticate independently of Clerk.
  Signing out ends the app session, without revoking other devices.
- A synced journal is pinned to its Worker origin. Migration from a prior
  shared deployment or between Workers is not automatic. Changing the setup
  secret also affects access to saved model keys. Keep a secure backup.
- Delete from a paired device to clear its linked remote data. The app deletes
  the Clerk identity separately. The user owns the deployment and must remove
  the Worker, bucket, repository and other device copies separately. An
  unpaired device cannot discover or clear a remote workspace.

## Implemented behavior

Uploads accept JPEG, PNG, and WebP, up to 2 MiB. The authenticated Worker checks
stream length, declared type, and file signature before forwarding to the owning
Durable Object. The DO revalidates and serializes the write against account
deletion. Its R2 key starts with an encoded account prefix; callers cannot choose
another account's prefix. Downloads require authentication and use private,
no-store responses. The bucket has no public URL. Task/project events store only
a stable Worker image URL; image bytes and credentials never enter the journal.

Replacing or clearing a cover leaves the previous object available for undo and
frozen chat receipts. Account deletion fences new uploads, removes all objects
under that account's prefix, and fails visibly if cleanup fails. No automatic
orphan collection is implemented. Unattached uploads after a failed task save
also remain until account deletion. Account/connection changes fence asynchronous
client requests and in-memory private image display.

Open Graph discovery runs on the client; browser CORS or an unavailable site can
prevent it. The site icon, project image, or generated tile remains available.
Remote cover URLs are references, so a third-party host may later change their
bytes even though the closed receipt's selected URL is frozen.

## Verification limits

Automated host tests exercise authentication, type/size rejection, private reads,
missing objects, errors, and prefix separation. Client tests exercise credentials,
same-origin enforcement, upload receipts, and session cancellation. These do not
establish a deployed R2 binding, Cloudflare account setup, or native photo-picker
behavior. Verify upload, reload, a second signed-in device, offline fallback, and
account deletion against your configured deployment before tester acceptance.
