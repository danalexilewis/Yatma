---
type: plan
id: plans-testflight-2026-12-17
title: Yatma private iOS TestFlight · 17 December 2026
status: mixed
updated: 2026-12-19
summary: Execution checklist for the 0.2.0 local iOS TestFlight on main 77d7ed6. Upload stays held until one phone passes.
tags: [yatma, release, ios, testflight]
---

# Private iOS TestFlight

**Candidate.** `77d7ed6cef13303721c3e6aeedb026d5fd9838a0` on main. Version 0.2.0. Bundle `com.yatma.app`. iOS 17 or later. One internal tester, then the agreed group.

**Hold the upload** until step 8 passes on a physical iPhone. **Status: untested — walk this on a clean checkout before you sign.** The 16 December simulator pass was a working-tree copy. Evidence is below. Dates are Pacific/Auckland.

## Saturday 19 December · execution checklist

Walk the steps in order. Stop at the first failure. Write the result in the record before you continue.

**Rails.** Use a clean worktree. Leave the shared `feat/today-home` checkout alone. Local and signed out: no Clerk, Gmail, sync, or model keys. Production is the store build. Preview is ad hoc — do not upload it. Do not revoke a shared certificate. One upload. One first tester. No web app, Worker, Android, OTA, public link, external beta, or App Store review. Testers must already be eligible App Store Connect users.

### 1 · Clean tree

```sh
git fetch origin
git worktree add --detach "$HOME/yatma-testflight" 77d7ed6cef13303721c3e6aeedb026d5fd9838a0
cd "$HOME/yatma-testflight"
git status --short
git rev-parse HEAD
node -v
pnpm -v
```

You should now see: an empty status, `HEAD` `77d7ed6cef13303721c3e6aeedb026d5fd9838a0`, Node `v24.24.0`, pnpm `11.10.0`. Stop if either tool version differs.

### 2 · Repo checks

From that worktree:

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm typecheck
pnpm check:web
pnpm check:boundaries
pnpm check:features
pnpm check:specs
```

You should now see: each command exit 0.

### 3 · Unsigned iOS compile

Use a disposable copy of the same SHA with no `ios/` directory. Xcode 27.2. CocoaPods 1.17.0. Stop if either differs.

```sh
cd apps/mobile
export CI=1 APP_VARIANT=production EXPO_NO_DOTENV=1
pnpm exec expo export --platform ios
pnpm exec expo prebuild --platform ios --no-install
cd ios
pod install --no-repo-update
NODE_ENV=production xcodebuild -workspace Yatma.xcworkspace -scheme Yatma \
  -configuration Release -destination 'generic/platform=iOS' \
  -derivedDataPath build CODE_SIGNING_ALLOWED=NO build
APP=build/Build/Products/Release-iphoneos/Yatma.app
plutil -p "$APP/Info.plist" | grep -E 'CFBundleIdentifier|CFBundleShortVersionString|CFBundleVersion|MinimumOSVersion|UIApplicationShortcutItems'
ls "$APP/Yatma" "$APP/main.jsbundle" "$APP/EXUpdates.bundle/app.manifest"
grep -c ClerkExpo Podfile.lock
```

You should now see: `com.yatma.app`, short version `0.2.0`, minimum OS `17.0`, no shortcut items, the three bundle paths, and a ClerkExpo count above zero.

### 4 · Apple access

Open [App Store Connect](https://appstoreconnect.apple.com/apps) and the EAS credentials screen. Fill every line. Stop if one is blank, or if any internal group assigns builds automatically.

```sh
cd "$HOME/yatma-testflight/apps/mobile"
npx eas-cli@28.3.1 whoami
npx eas-cli@28.3.1 project:info
npx eas-cli@28.3.1 build:version:get --platform ios --profile production
npx eas-cli@28.3.1 credentials --platform ios
```

You should now see: account `@danalexilewis/yatma`, project `6e4f3e01-a7fe-4b07-9e4d-a37f0798600f`, and a remote build number. On 16 December that number was 1 and production had no credentials for `com.yatma.app`. Record what is there now.

| Write this down | Value |
| --- | --- |
| Team name and team ID | |
| Agreements current | |
| Numeric Apple ID for `com.yatma.app` | |
| Latest TestFlight version and build | |
| Remote EAS build number | |
| Distribution certificate and App Store profile present | |
| Sign in with Apple and Push match the generated entitlements | |
| Internal group, automatic distribution off | |
| First tester, one person | |

### 5 · Publish the handbook

The handbook does not gate the iOS compile. It does gate the link in the tester notes. From the clean worktree, after step 2:

```sh
pnpm exec playwright install chromium
pnpm --filter @yatma/handbook typecheck
pnpm --filter @yatma/handbook build
pnpm exec playwright test --config apps/handbook/playwright.config.ts
pnpm storyboard --config apps/handbook/playwright.config.ts
```

You should now see: all four commands exit 0, and **Walk through your first task** matches a local signed-out trial.

Publish only `apps/handbook/out/` at the root of a dedicated HTTPS site. Keep `_next/` and `search.json` beside `index.html`. Record the previous deployment before you replace it. A `/docs/` subdirectory needs a base-path change and a rebuild.

On a phone: open the homepage, follow **Walk through your first task**, reload `/getting-started/` directly, search **OpenRouter**, open **AI and your own key**, follow **See the request path**, and check both diagrams on `/architecture/`. Open the GitHub links. You should now see: each of those pages load. Put the getting-started URL in the tester notes only after that.

### 6 · Sign and build

Start only after steps 1–4 pass. Stay in `apps/mobile` of the clean worktree.

```sh
npx eas-cli@28.3.1 build --platform ios --profile production
```

Confirm the project, team, entitlements, and revision `77d7ed6` before EAS starts. You should now see: a finished build ID, SDK, version `0.2.0`, and a build number greater than the number from step 4.

### 7 · Upload once

```sh
npx eas-cli@28.3.1 submit --platform ios --profile production --id "${IOS_BUILD_ID:?Set the verified build ID}"
```

Confirm the app in the prompt. `submit.production.ios` has no `ascAppId`. Wait until TestFlight finishes processing. The plist already sets `ITSAppUsesNonExemptEncryption` to false; answer the compliance prompt to match the binary. You should now see: that build available, assigned only to the first tester.

**What to Test.** Use a fresh folder and sample tasks. Try editing offline, planning Today, and starting Focus. Close and reopen Yatma. Tell us if tasks disappear, repeat, or become inaccessible. Include device, iOS version, build number, and steps. Leave personal content out of screenshots. Cloud sync, voice transcription, and connected accounts are outside this test.

### 8 · One phone

Install that build from TestFlight. Empty local Files folder. Synthetic data. One writer.

1. Cancel the Files picker. You should now see: the choose-folder screen, and no workspace.
2. Choose a folder that already contains a file. You should now see: a prompt to pick another folder. The existing file is unchanged.
3. Create an empty folder named Yatma and choose it. You should now see: Today.
4. Add a task, edit it offline, reorder, force-quit, and reopen. You should now see: exactly one task, with the edit.
5. If access expires, reconnect that same folder. You should now see: the same task, once.
6. Start Focus and choose **Keep open**. You should now see: the task still open.
7. Finish with **Complete without logging time**, force-quit, and reopen. You should now see: the task completed, with no minutes stored.
8. Add a second task and finish it with a known duration. You should now see: that duration once.
9. Stay offline. You should now see: no microphone prompt and no image picker.
10. Deny notifications. The Focus timer still runs. Then grant access, and enable Focus timers, Morning review, and Waiting for one at a time. Reschedule one reminder and cancel another. You should now see: one alert for the live reminder, and no alert for the cancelled one.
11. More → Projects → a project → Overview. Chevron back to Projects, then to More. Open Focus from More, dismiss the soundscape chooser, then close Focus. You should now see: More.
12. At the largest text size, open Capture, task details, Review, and the file reader. You should now see: **Close** on screen.
13. Open Settings and Account. Long-press the icon. You should now see: where the files are, whether AI is configured, and no Dictate shortcut.

iPad waits until this iPhone pass is recorded. A failure stops the group. Expire the build in TestFlight. Keep the phone’s files and do not uninstall. Fix on a new SHA and use a higher build number.

### 9 · Widen

Only after step 8 passes on this build. Add the group from step 4. You should now see: one install of the same build number.

| Release record | Result |
| --- | --- |
| Owner, SHA `77d7ed6`, minimum iOS, version 0.2.0 | |
| Handbook URL, deployment ID, rollback target, phone checks | |
| Apple team, app ID, group, automatic distribution off | |
| EAS build ID, build number, processing, compliance | |
| Device, iOS version, first result, retry, limitations | |
| Decision and time NZDT | Hold until step 8 passes |

## Baseline evidence on Wednesday 16 December

The [execution checklist](#saturday-19-december--execution-checklist) replaces the Wednesday and Thursday boxes. These notes stay as evidence. Code since this rehearsal landed in [#33](https://github.com/danalexilewis/Yatma/pull/33) and [#34](https://github.com/danalexilewis/Yatma/pull/34). This follows the [current storage model](../../README.md#local-storage) and [local workspace plan](local-tasks-durable-agents.md). Skip the older [store guide](../development/app-store-release.md)'s hosted setup. See the [implementation ledger](ios-ux-review.md#implementation-ledger).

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

Execution is [step 5](#5--publish-the-handbook). The notes below are the original unchecked list. The [Fumadocs handbook](../../apps/handbook/README.md) ships independently of the iOS build. The upload hold stays in place. The handbook host and URL are still to be recorded.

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

Execution is [steps 6–9](#6--sign-and-build). The boxes below are the original list.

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
