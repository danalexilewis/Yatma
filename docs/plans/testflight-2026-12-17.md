---
type: plan
id: plans-testflight-2026-12-17
title: Yatma private iOS TestFlight · 17 December 2026
status: mixed
updated: 2026-12-16
summary: Native build findings, signing prerequisites and internal TestFlight run sheet for a local workspace trial.
tags: [yatma, release, ios, testflight]
---

# Private iOS TestFlight · Thursday 17 December 2026

**Hold the upload.** The native fixes now compile in Release for iOS Simulator. Confirm iOS 17 or later on tester devices, freeze a clean candidate and establish Apple signing access. See the [implementation and test evidence](ios-ux-review.md#implementation-ledger). Aim for one internal tester to install the exact signed build, edit a synthetic task offline, reopen it after a cold start and finish a Focus session. Expand only to the intended internal group after that passes. All dates use Pacific/Auckland.

Assume a local, signed-out trial with no provider keys. This follows the [current storage model](../../README.md#local-storage) and [local workspace plan](local-tasks-durable-agents.md). Skip the older [store guide](../development/app-store-release.md)'s hosted setup and sync steps. No web app, Worker, Android, OTA update, public link, external beta or App Store review in this run. If testers aren't eligible App Store Connect users, revisit distribution first.

## Baseline evidence on Wednesday 16 December

- **Source.** Remote main was `59431fe03a8ba4aafebdfb3790cd0effcfb12364`. Used a clean Git archive for preflight. The shared checkout was a dirty `feat/today-home` at `3b4470f`, with untracked review artifacts. Use a clean release checkout for EAS. The tested baseline needs a fix before it becomes a candidate.
- **Passed.** Node 24.24.0, pnpm 11.10.0, frozen install, 692 tests in 130 files, workspace typechecks, check:web (TypeScript only), boundaries, feature index and specs. Expo exported the iOS Hermes bundle and generated the iOS project with prebuild --no-install. The generated icon was 1024 × 1024 with no alpha. No browser journey or device test claimed.
- **Failed.** CocoaPods 1.17.0 with Xcode 27.2 skipped ClerkExpo 4.6.8 because it requires iOS 17.0 and the generated project targets 16.4. React Native 0.88.0-rc.3 then tried adding ClerkKit and ClerkKitUI to a missing target in spm.rb. The post-install hook failed with `undefined method 'package_product_dependencies' for nil`. No Xcode workspace was produced. Leaving the Clerk key blank does not prevent native dependency resolution.
- **EAS read-only checks.** CLI 28.3.1 authenticated to `@danalexilewis/yatma`, project `6e4f3e01-a7fe-4b07-9e4d-a37f0798600f`. iOS builds list empty, remote build number 1, production credentials screen reported no credentials for `com.yatma.app`. No plain or sensitive production variables reported. The production channel lookup found no channel. No Apple account login, signing change, EAS build or submission performed. Apple-side history is unknown.

## Build fixes applied after the rehearsal

1. Added `"@clerk/expo"` to the plugins in [app.json](../../apps/mobile/app.json). The installed plugin set both the generated Podfile properties and Xcode project to iOS 17.0. CocoaPods installed 146 pods including ClerkExpo. This excludes iOS 16 devices.
2. With that change alone, the unsigned Release build failed during Expo Updates resource generation. [Metro](../../apps/mobile/metro.config.js) required local HTTPS certificates when `createUpdatesResources.js` generated the embedded manifest. Metro now treats this script like the two existing export commands. Never upload development certificates. In a configuration probe without certificates, all three packaging paths loaded and `expo start` still refused to start.

**Result.** After both changes, an incremental unsigned Release build for generic iOS succeeded on Xcode 27.2. Verified the arm64 executable, main.jsbundle and EXUpdates.bundle/app.manifest inside Yatma.app. Its plist reported com.yatma.app, 0.2.0 (local build 1), minimum iOS 17.0. All 692 tests passed again. A clean signed build and real device launch remain open.

The shared checkout now includes both changes. Production prebuild and Pods completed in an isolated copy. An arm64 Release simulator build launched on iPhone 17e, iOS 26.5. Its plist confirms the iOS 17.0 minimum and contains no home screen shortcuts. The unsupported Dictate entries were removed. Recheck the signed build on a phone.

## Wednesday 16 December · Deploy the handbook

The [Fumadocs handbook](../../apps/handbook/README.md) ships independently of the iOS build. The TestFlight upload hold stays in place. The handbook host and URL are still to be recorded.

- [ ] **H1 · Build and check.** Use a clean revision containing the handbook and lockfile. From the repository root with Node 24, pnpm 11.10.0 and Python 3, run the following commands. Stop the handbook rollout if any fail. Inspect the storyboard and confirm the getting-started steps match the local, signed-out trial.

```sh
git rev-parse HEAD
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
pnpm --filter @yatma/handbook typecheck
pnpm --filter @yatma/handbook build
pnpm exec playwright test --config apps/handbook/playwright.config.ts
pnpm storyboard --config apps/handbook/playwright.config.ts
```

- [ ] **H2 · Publish the static site.** Confirm the handbook hostname and intended audience. Record the previous deployment for rollback. Publish only the contents of `apps/handbook/out/` at the root of a dedicated HTTPS site with directory indexes. Keep `_next/` and `search.json` alongside `index.html`. The build uses root-relative paths. A shared `/docs/` subdirectory requires a base-path change and a rebuild. No Worker, app credentials or AI keys are needed.
- [ ] **H3 · Verify before sharing.** On a phone, open the published homepage, follow **Walk through your first task** and reload `/getting-started/` directly. Search for **OpenRouter**, open **AI and your own key**, follow **See the request path** and check both diagrams on `/architecture/`. Verify that the GitHub development and collaboration links work for the intended audience. Record the URL, revision and result below. Include the verified getting-started link in the internal tester notes. If checks fail, restore the previous static deployment or withdraw the first release and withhold the link until rechecked.

## Wednesday preparation

- [ ] **T1 · Resolve native linking** (none). Confirm the minimum supported iOS version and tester devices. Keep both fixes in the candidate for iOS 17+. If 16.4 is required, keep the Metro fix and evaluate excluding the unused native Clerk views from iOS autolinking or upgrading to the split Clerk packages in a separate candidate. Check launch, Account and Settings for missing module errors. Keep generated iOS files out of Git. Repeat clean prebuild, Pods and unsigned Release compile below. Record which path passed.
- [ ] **T2 · Verify Apple access** (none). Open [App Store Connect](https://appstoreconnect.apple.com/apps). Check membership, team, agreements, bundle ownership, app record and numeric Apple ID. Compare existing versions and build numbers with EAS before incrementing. Confirm distribution certificate, matching App Store profile, Apple sign-in and push capabilities against the generated entitlements, and access to an upload key. Check existing groups for automatic distribution before uploading. Identify the single first tester and eligible internal group.
- [ ] **T3 · Freeze scope and SHA** (T1, T2). Keep version 0.2.0 if available and runtime-compatible. The [mobile profile](../../apps/mobile/eas.json) auto-increments the remote build number only. Confirm Dictate remains absent in the signed plist and on the device. Record any deferred limitation. Keep Clerk, Gmail, sync and template variables unset for local testing. Record final clean SHA after fixes and rerun these checks from its repository root, stopping on failure.

```sh
git status --short
git rev-parse HEAD
pnpm install --frozen-lockfile
pnpm test
pnpm typecheck
pnpm check:web
pnpm check:boundaries
pnpm check:features
pnpm check:specs
```

Run the native rehearsal in a disposable copy of that SHA without an existing ios directory. Leave the EAS checkout clean.

```sh
cd apps/mobile
export CI=1 APP_VARIANT=production EXPO_NO_DOTENV=1
pnpm exec expo export --platform ios
pnpm exec expo prebuild --platform ios --no-install
cd ios
pod install --no-repo-update
NODE_ENV=production xcodebuild -workspace Yatma.xcworkspace -scheme Yatma \
  -configuration Release -destination 'generic/platform=iOS' CODE_SIGNING_ALLOWED=NO build
```

## Thursday execution

- [ ] **T4 · Sign and build** (T3). From the clean release checkout use the app directory because the root eas.json has different profiles. Verify identity and version, then configure or reuse the team's credentials interactively. Avoid revoking shared certificates. Use production for store signing. Preview is ad hoc. Stop if project, signing team, entitlements or revision differ. Record EAS build ID, SDK, version and actual build number on success.

```sh
cd apps/mobile
npx eas-cli@28.3.1 whoami
npx eas-cli@28.3.1 project:info
npx eas-cli@28.3.1 build:version:get --platform ios --profile production
npx eas-cli@28.3.1 credentials --platform ios
npx eas-cli@28.3.1 build --platform ios --profile production
```

- [ ] **T5 · Upload once** (T4). Stay in apps/mobile. Set IOS_BUILD_ID to the verified ID from T4. Confirm the exact app interactively because submit.production.ios omits ascAppId. Wait for processing, check encryption compliance against the binary and resolve any missing information. Confirm the build is available in TestFlight. Assign only to the first internal tester initially.

```sh
npx eas-cli@28.3.1 submit --platform ios --profile production --id "${IOS_BUILD_ID:?Set the verified build ID}"
```

- [ ] **T6 · Device acceptance and distribution** (T5). Install from TestFlight on a physical iPhone. Use an empty local Files folder, synthetic data and a single writer. Cancel Files, then retry with large text. Check that an occupied test folder stays unchanged. Choose a new empty folder, add a task directly to Today, edit offline, reorder, force-quit and reopen. If access expires, [reconnect the same folder](../../apps/mobile/src/db/phoneFolder.ts). Confirm exactly one saved task, then run Focus, choose Keep open, finish without logging time and check completion after reopening. Repeat with a second task and a known duration. Confirm no microphone or image picker appears offline. Check notification denial, opt-in, one alert and cancellation. From More, open Projects, a project and Overview. Use the chevrons to return to Projects, then More. Open Focus from More, dismiss the soundscape chooser, then close Focus and confirm More returns. Check Close stays reachable at large text sizes in Capture, task details, Review and the file reader. Open Settings, Account and long-press the icon. Verify iPad separately before including tablet testers. Record failures and retries against the same build. On pass add only the agreed internal group and confirm one install.
  - [ ] **Local reminders on the signed build.** In **Settings → Notifications**, deny permission first and verify that the Focus timer still runs. Grant access in iOS Settings and return to Yatma. Enable Focus timers, Morning review and Waiting for one at a time. Use synthetic work and check delivery with the phone locked. Reschedule one reminder and cancel another, then check that neither old alert fires. Record the iOS version and outcomes.

**What to Test** — Use a fresh folder and sample tasks. Try editing offline, planning Today and starting Focus. Close and reopen Yatma. Tell us if tasks disappear, repeat or become inaccessible. Include device, iOS version, build number and steps. Leave personal content out of screenshots. Cloud sync, voice transcription and connected accounts are outside this test.

## Decisions and recovery

| Risk | Likelihood | Impact | Mitigation | Remaining concern |
| --- | --- | --- | --- | --- |
| Native linking or manifest failure prevents archive | Lower after simulator build | High | T1 and T3 compile before EAS | Hosted toolchain can differ |
| Signing or processing delays distribution | Medium, EAS credentials absent | High | T2 and T4–T5 check Apple early | Apple processing time |
| Automatic assignment exposes untested build | Unknown, treat as medium | High | T2 and T5 inspect groups before upload | Existing group settings |
| Folder access expires on restart | Medium, device grant unverified | High | T6 test reconnect and persistence | Other Files providers untested |

If installation, cold launch or persistence fails, halt expansion. Expire an unsafe build in TestFlight. Preserve files and diagnostics, avoid uninstalling or resetting a workspace, fix on a new SHA and repeat with a higher build number. No OTA workaround for native changes.

| Release record | Result |
| --- | --- |
| Handbook URL, SHA, deployment ID, rollback target and live checks | Pending H1–H3 |
| Owner, final SHA, minimum iOS, version | Pending |
| Apple team, app ID, group, automatic distribution checked | Pending |
| EAS ID, build number, processing and compliance | Pending |
| Device, OS, first result, retry, limitations, redacted evidence | Pending |
| Decision, time NZDT, follow-up | Hold pending T1–T6 |

## References checked 16 December 2026

- [Clerk SDK split](https://clerk.com/changelog/2026-10-20-expo-native-components-package) explains the alternative to linking native views. The locked podspec determines this candidate's minimum.
- Expo documents [monorepo command location](https://docs.expo.dev/build-reference/build-with-monorepos/), [runtime compatibility](https://docs.expo.dev/eas-update/runtime-versions/) and [iOS submission](https://docs.expo.dev/submit/ios/).
- Apple covers [internal tester eligibility and automatic assignment](https://developer.apple.com/help/app-store-connect/test-a-beta-version/add-internal-testers/) and [stopping a build](https://developer.apple.com/help/app-store-connect/test-a-beta-version/stop-testing-a-build/).
