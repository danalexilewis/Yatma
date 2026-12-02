# Cloudflare setup for personal Yatma

Use your own Cloudflare account for your Yatma backend and uploaded task/project
covers. You do not need the separate Cloudflare Images product. Yatma stores
files as objects in a private **R2 bucket**; a **Durable Object** owns each signed-in
account's journal, sync, and upload lifecycle. Built-in covers stay in the app;
link images and Gravatar load from their existing hosts.

1. Create a [Cloudflare account](https://dash.cloudflare.com/sign-up).
2. In **Storage & databases → R2 → Overview**, enable R2. Complete the account's
   subscription/checkout flow if requested. The
   [R2 setup guide](https://developers.cloudflare.com/r2/get-started/) describes
   the current flow. R2 includes a free allowance, not unlimited free storage;
   review [pricing](https://developers.cloudflare.com/r2/pricing/) before enabling
   it. Leave bucket public access disabled.
3. Configure the Worker's `.env` from `.env.example`, including Clerk, the stable
   model-key encryption secret, and exact HTTPS browser origins. Authenticate
   Alchemy to this Cloudflare account using the project's normal deployment
   credentials. Do not put Cloudflare API tokens or R2 keys in the mobile app.
4. Run `cd apps/worker && STAGE=dev pnpm deploy` with Node 24 and pnpm 11.10.0.
   Alchemy creates the stage's private `Images` R2 bucket and `UserSpace` Durable
   Object resources and binds them together. There is no manual bucket name or
   S3 key to paste into the app. Use the intended stage consistently; a new
   stage creates a separate backend and bucket.
5. Set `EXPO_PUBLIC_SYNC_URL` to that Worker's HTTPS/WSS address and configure
   the matching Clerk publishable key. Open **Settings → Image storage** to check
   the authenticated connection, then choose **Upload image** on a task or project.

The setup guidance is visible in Settings. There is no automated in-app
Cloudflare signup or deployment wizard. Deployment remains an owner operation;
none was performed during implementation.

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
