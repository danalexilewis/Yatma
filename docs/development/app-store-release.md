---
type: guide
id: development-app-store-release
title: "Yatma store release run sheet"
status: reference
summary: "Run sheet for signed builds, store submissions, and release checks."
tags:
  - yatma
  - release
  - native
---

# Yatma store release run sheet

Use one copy per release. The release owner fills in the record and checks each
box against **one commit**. A local export, a signed build, a test distribution
and a public release are four separate milestones.

| Record | Value |
| --- | --- |
| Owner, date, candidate SHA, marketing version | |
| Public web origin, deployed revision, template repo and SHA | |
| iOS EAS build ID, build number, TestFlight result | |
| Android EAS build ID, version code, Play track result | |
| Device evidence, open defects, go or hold decision | |
| Review references, release time, monitoring owner | |

## 1. Check the release scope

**Hold public submission until these gaps are resolved.** Internal testing can
start earlier with disposable accounts and synthetic data.

- [ ] **Reviewer access.** Yatma currently offers an email code or Apple sign-in.
  An app reviewer cannot depend on access to your inbox. Provide a repeatable
  sign-in path. [Clerk’s App review account](https://clerk.com/docs/expo/guides/development/deployment/app-review)
  requires password support in our custom form. Enabling it in Clerk alone
  won’t work. Test from a clean install without a one-time code.
- [ ] **Privacy and deletion.** Publish support, privacy and deletion-request
  pages. Link the policy inside Yatma and in both listings. Verify in-app
  deletion, Apple token revocation where applicable, and a working
  [web deletion request](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en)
  without reinstalling the app. Explain what happens to unpaired devices,
  exported files, user-owned Workers and buckets.
- [ ] **AI.** Before personal data reaches OpenRouter or a model provider,
  disclose what is sent and obtain explicit permission. Check background
  curation too. Verify content safeguards and in-app reporting for generated
  replies. Review links to external services and paid keys by storefront.
  See [Apple §§2.1, 3.1 and 5.1](https://developer.apple.com/app-store/review/guidelines/),
  [Play AI policy](https://support.google.com/googleplay/android-developer/answer/13985936?hl=en)
  and [Play payments](https://support.google.com/googleplay/android-developer/answer/9858738?hl=en).
- [ ] **Voice and integrations.** The personal template supplies neither
  transcription nor Gmail credentials. The current image-picker config also
  removes Android microphone access. Configure and test these features or
  hide unsupported entry points and exclude them from store claims. Check the
  generated Android manifest and the iOS Dictate shortcut on a device.

## 2. Prepare the publisher accounts

- [ ] Confirm ownership of `com.yatma.app` in Apple Developer and Play Console
  **before** uploading. Match the [mobile config](../../apps/mobile/app.json)
  and EAS project `6e4f3e01-a7fe-4b07-9e4d-a37f0798600f`. Resolve any mismatch
  before creating credentials. Set the intended `expo.version` in the candidate
  commit. It currently defaults to `0.2.0`.
- [ ] Apple Developer Program and [App Store Connect](https://appstoreconnect.apple.com/apps)
  access, agreements and app record are ready. Enable Sign in with Apple for
  the bundle ID and provision the entitlement. Record the numeric Apple ID.
  Use the correct team, distribution certificate, profile and submission key.
- [ ] Create or confirm the app in [Play Console](https://play.google.com/console/).
  Confirm Play App Signing and the upload keystore. Reuse the registered
  upload key for updates. Grant the submitting service account access to
  this app and configure its Google service account key in EAS Credentials.
- [ ] Configure one [production Clerk instance](https://clerk.com/docs/guides/development/deployment/production)
  with verified domains, Native API, web and native origins and redirects,
  email-code registration and login, Apple sign-in and self-deletion.
  Verify the production app signatures and `yatma` scheme.
- [ ] In EAS **production** and the web build environment set the same
  `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` and `EXPO_PUBLIC_WORKER_TEMPLATE_URL`.
  Use the live publishable key and public template repository URL. Leave
  `EXPO_PUBLIC_SYNC_URL` unset. Never put Clerk secrets, signing files,
  Cloudflare tokens, setup codes or model keys in public variables or Git.

## 3. Verify and publish the dependencies

In a clean checkout of the release commit, use Node 24 and pnpm 11.10.0.
Run from the repository root. Stop on the first failure.

```sh
git status --short
git rev-parse HEAD
pnpm install --frozen-lockfile
pnpm test
pnpm -r typecheck
pnpm check:boundaries
pnpm check:specs
pnpm check:features
pnpm exec playwright install --only-shell chromium
pnpm test:web
```

- [ ] Set `YATMA_WEB_ORIGIN` to the exact HTTPS origin of the hosted app.
  Build the [standalone template](cloudflare-images.md#publisher-setup).
  Verify the origin, bindings and empty secret example before publishing.

```sh
: "${YATMA_WEB_ORIGIN:?Set the production HTTPS origin}"
pnpm --filter @yatma/worker build:personal
cat apps/worker/dist/personal/wrangler.jsonc
```

- [ ] Publish only `worker.js`, `wrangler.jsonc` and `.dev.vars.example`
  at the root of the public GitHub or GitLab template repository. Record its
  commit. Confirm [Deploy to Cloudflare](https://developers.cloudflare.com/workers/platform/deploy-buttons/)
  prompts for the private `YATMA_SETUP` secret. Never include local Wrangler state.
- [ ] With both public variables exported in the web build environment, run

```sh
: "${EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY:?Set the production publishable key}"
: "${EXPO_PUBLIC_WORKER_TEMPLATE_URL:?Set the template repository URL}"
pnpm --filter @yatma/mobile exec expo export --platform web
```

  Deploy `apps/mobile/dist/` to the intended HTTPS origin. Serve real assets
  before the SPA fallback to `index.html`. Verify direct navigation to
  `/settings`, `/sqlite-broker.js`, the SQLite worker and WASM MIME type.
  Check [SQLite web isolation](https://docs.expo.dev/versions/latest/sdk/sqlite/#web-setup)
  with `Cross-Origin-Opener-Policy: same-origin` and
  `Cross-Origin-Embedder-Policy: require-corp`. Confirm sign-in and setup
  still work with the deployed headers.

## 4. Build and distribute privately

Run all [EAS monorepo commands](https://docs.expo.dev/build-reference/build-with-monorepos/)
from **apps/mobile**. The root EAS file has different profiles. Use EAS CLI
28.3.1 or recheck the commands against the installed version.

```sh
cd apps/mobile
npx eas-cli@28.3.1 login
npx eas-cli@28.3.1 whoami
npx eas-cli@28.3.1 project:info
npx eas-cli@28.3.1 env:list production
pnpm exec expo config --type public
```

- [ ] Verify the account, project and variables privately. The [production
  profile](../../apps/mobile/eas.json) uses remote auto-increment and the
  production update channel. For an existing listing, check remote version
  counters against the stores before building. Verify the runtime version and
  update compatibility. Preview builds are internal and Android preview is an APK.
- [ ] Confirm [Apple’s SDK minimum](https://developer.apple.com/support/upcoming-requirements/)
  and [Play target API](https://developer.android.com/google/play/requirements/target-sdk)
  against the actual build logs and artifacts. Run each build separately.

```sh
npx eas-cli@28.3.1 build --platform ios --profile production
npx eas-cli@28.3.1 build --platform android --profile production
```

- [ ] Record both successful build IDs, SHA, versions and signing identities.
  Set `IOS_BUILD_ID` and `ANDROID_BUILD_ID` to those exact EAS IDs. Check
  for any pending store releases before uploading. Stay in `apps/mobile`.

```sh
npx eas-cli@28.3.1 submit --platform ios --profile production --id "${IOS_BUILD_ID:?Missing iOS build ID}"
npx eas-cli@28.3.1 submit --platform android --profile production --id "${ANDROID_BUILD_ID:?Missing Android build ID}"
```

- [ ] **iOS.** Confirm the existing App Store Connect record interactively.
  The profile leaves `ascAppId` unset. For automation configure the numeric
  Apple ID first. Wait for [TestFlight processing](https://docs.expo.dev/submit/ios/),
  answer export compliance after checking the encryption declaration and
  assign internal testers.
- [ ] **Android.** Confirm the AAB and version code in **Internal testing**.
  [Expo Submit](https://docs.expo.dev/submit/android/) can create the first
  internal release. Alternatively upload that same AAB manually once.
  Finish any draft setup, add testers and verify the opt-in link. For personal
  accounts created after 13 November 2023, complete the [closed test](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en)
  with at least 12 continuously opted-in testers for 14 days, then apply for
  production access. Internal testing alone doesn’t qualify.

## 5. Test the actual candidates

- [ ] On iPhone, iPad, Android and web, open local tasks without signing in,
  edit offline, restart and verify persistence. Sign in and verify separation
  from the signed-out journal. Test email and Apple where available.
- [ ] As a new user, follow [the guide](cloudflare-images.md#connect-your-workspace)
  without developer tools. Deploy into a disposable Cloudflare account.
  Verify private R2, Durable Object storage and rejection of a wrong setup
  code. From the repo root run `YATMA_TEST_BASE_URL="$WORKER_ORIGIN" node e2e/service/health.mjs`
  against the test Worker. Expect stage `personal` and anonymous socket rejection.
- [ ] Pair another device. Check private upload and sync in both directions.
  Save a capped test OpenRouter key. Send one task request, disconnect after
  acceptance, then reconnect. Verify one change, one reply and no duplicate.
  Remove the key and verify there is no publisher fallback.
- [ ] Sign out, switch accounts and test deletion with disposable identities.
  Verify paired remote cleanup, local cleanup, Clerk deletion and isolation
  of the other account. Test unpaired deletion and partial failure separately.
  Record the [device and connected checks](feature-verification.md#device-checks)
  and [remaining release gates](../feature-index.md#release-gates).
- [ ] Test an upgrade from the previous release and an older personal Worker.
  A synced journal is pinned to its origin. Stop if an existing user needs a
  migration that has no tested path. Never reset a user’s database.

## 6. Submit for review and release

- [ ] Prepare descriptions, category, age/content ratings, countries, price,
  icons, screenshots for supported devices, release notes and support contacts.
  Describe optional cloud setup, GitHub or GitLab, R2 billing details and
  separate AI charges. Reconcile [App Privacy](https://developer.apple.com/app-store/app-privacy-details/)
  and [Data safety](https://support.google.com/googleplay/android-developer/answer/10787469?hl=en)
  with Clerk identity, hosting logs, SDKs, user storage and AI data flows.
- [ ] Give each store a separate synthetic review account and preconfigured,
  capped test workspace. In private review fields only, supply login details,
  the demo Worker URL and setup code. Include steps for **Settings → Account →
  Set up cloud storage → Connect another device**, then create a task by chat.
  Reviewers should need no personal cloud account, payment or API key.
  Keep [review access](https://support.google.com/googleplay/android-developer/answer/15748846?hl=en)
  working throughout review. Never share production user credentials.
- [ ] **Apple.** Select the tested build for the version, complete review
  information, choose manual release, [add for review and submit](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-an-app/).
  After approval and sign-off, release the version.
- [ ] **Google.** Finish App content, App access and permission declarations.
  Promote the tested bundle to production once eligible. Review countries
  and publishing controls, send for review, then confirm publication status.
  Use a staged rollout for eligible updates.
- [ ] Install from both public listings. Recheck sign-in, pairing and sync.
  Monitor crashes, authentication errors and support reports without collecting
  task content or credentials. Record results in the release record.

**If a check fails**, hold review or publication and pause eligible rollouts.
Restore the last compatible web deployment and template revision. Existing
user Workers are independent and require an owner-applied update. Ship a
corrected signed build with a higher build number or version code for installed
native clients. Preserve journals, secrets and storage throughout recovery.
