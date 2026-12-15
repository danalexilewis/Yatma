---
type: review
id: plans-ios-ux-review
title: Private iOS beta · first-use and daily workflow review
status: evidence
updated: 2026-12-16
summary: Release recommendations for signed-out testers, with observed behavior separated from proposed changes.
tags: [yatma, ios, release, usability]
---

# Can a new tester get one real task done?

**After implementation** · The local build now compiles and the main task flow works in web testing. See the [implementation ledger](#implementation-ledger) for simulator evidence and the remaining physical iPhone checks before distribution.

**16 December 2026 · Original review** — Proceed with an owner smoke test. Fix the first-use dead ends before inviting the wider internal group. The app feels most coherent once the timer starts. It asks newcomers to understand storage, distinguish activities from tasks and work around unavailable services before they see that strength.

The first-session goal is simple. Choose where to keep tasks, write one, put it on Today, start it, finish it and find it after reopening. A tester should be able to do that without account setup, a provider key or help from the developer.

## Before adding testers

### 1. Restore access to the only first-launch action

**Release blocker, reproduced on iPhone 17e simulator, iOS 26.5.** The button is visible at default, XXXL, Accessibility Medium and Accessibility Large. At Accessibility Extra Large and Accessibility Extra Extra Large the title and button are both outside the viewport. Text runs under the status bar. Make this a safe-area-aware scrolling screen and preserve Dynamic Type. Test with an error message too.

![Native first launch at three Dynamic Type sizes](../images/ios-ux-review/folder.png)

[Folder setup](../../apps/mobile/src/features/settings/TaskFolderSettings.native.tsx) is the front door on iOS. It leads with file layout, deleted tasks, multiple writers, conflicts and backups. The only control assumes the tester knows how to create an empty folder in Files. The [gate](../../apps/mobile/src/features/settings/WorkspaceFolderGate.native.tsx) has no scroll container.

Lead with **Choose where to save your tasks**. Suggested instructions follow.

> In Files, choose On My iPhone, create an empty folder called Yatma, then open it. You can use Yatma offline.
>
> Keep this folder private. Anyone with access can read your notes and deleted tasks. Edit from one device at a time.

Use **Choose folder**. Keep backup guidance available under “About your files”. On failure, say whether a folder already contains files or access was denied. Never tell someone to empty an existing folder. If a grant expires, name the folder they need to reconnect.

**Accept when** returning from Cancel is safe, a non-empty folder stays untouched, the primary action is reachable at large text sizes and reopening the same folder restores exactly one copy of the task. Verify on an actual iPhone.

### 2. Stop offering actions that fail in the signed-out build

![First-use failures and completion prompt](../images/ios-ux-review/first-use.png)

| Evidence | Change for this beta | Pass condition |
| --- | --- | --- |
| **Observed** · Today → Plan today saves `/plan-today` and shows an OpenRouter error. Reload leaves the raw command and loses the explanation. A second tap adds a second command. One starter task explicitly recommends planning with the assistant. | Check readiness before [dispatching the command](../../apps/mobile/src/features/today/TodayScreen.tsx). Offer **Pick tasks** first and **Set up AI chat** second. Open AI chat settings directly. Use a readable label for successful requests. | With no key, tapping twice saves no failed command. Manual planning works. With a configured test provider, one tap makes one request. |
| **Observed** · Cogsworth → Account settings leads to “Sign-in isn’t available” alongside Clerk, Cloudflare, encryption, free-tier and billing copy. Settings → Account → Ping sync server asks the tester to connect. | Replace the [empty conversation card](../../apps/mobile/src/features/auth/CloudWelcome.tsx) with a useful local action. Hide unavailable account, sync, usage and provider messages in [Account](../../apps/mobile/app/%28auth%29/sign-in.tsx) and [Settings](../../apps/mobile/src/features/settings/SettingsScreen.tsx). Keep local export reachable. | No prominent link ends at an unavailable feature. A tester can tell where their files are and whether AI is configured. |
| **Source review** · [Dictation](../../apps/mobile/src/features/dictation/index.ts) can request mic access and start recording before it checks for a transcription service. [Upload image](../../apps/mobile/src/features/task/ImageUploadButton.tsx) opens the picker before the [client](../../apps/mobile/src/sync/imageClient.ts) checks its connection. [App config](../../apps/mobile/app.json) declares Dictate three times. | Gate both entry points before requesting access. Remove the shortcut from this build if it cannot complete. Keep typing and local edits available. | On a clean local install, no permission prompt or file choice leads to a known connection failure. Check the actual long-press menu. |

The exact missing-key error differs between the development proxy and [native release code](../../apps/mobile/src/sync/localDevChat.ts). Native also requires a key. No real messages, recordings, photos or credentials were sent to a provider during this review.

### 3. Let a tester finish a task without inventing time

**Observed** · Tap the circle beside “Welcome to Yatma”. The [dialog](../../apps/mobile/src/features/task/TimeReportDialog.tsx) shows “Training mode · 0 of 100 tasks”. Save is disabled until the user enters a positive duration. The other choice keeps the task open. The same prompt appears for a newly created task. The welcome task has no description to explain what to do.

**Product decision** · I recommend **Complete without logging time** alongside **Save and complete**. Preserve missing time as unknown and exclude it from [timing statistics](../../packages/core/src/taskTiming.ts). If mandatory reporting is central to this trial, exempt the sample walkthrough and explain how reporting improves the user's estimates before the first real completion. This recommendation changes the timing policy.

**Accept when** the welcome task can be finished truthfully, cancel retains it, and reopening preserves completion and any entered time without double counting.

## Make the daily path easier to read

![Scheduling, task details, review and the Focus timer](../images/ios-ux-review/daily-loop.png)

| Priority | What I saw | Recommended change and check |
| --- | --- | --- |
| High | Today opens with six similar tiles, three preloaded activities, an activity form and no obvious way to create a task. A new scheduled task lands fourth. Focus opens Mindfulness. | Lead with **Add task** and **Start [current item]**. Offer the sample routine as a choice. Move Templates and Insert break into the existing menu. Verify a fresh tester can start their own task without clearing defaults. |
| High | Review reports 0 min planned and 480 min left. Focus counts 45 minutes for the three activities. Chat says there are no tasks planned. These views count different things. | Show **0 tasks · 3 activities · 45 min**. Label the task budget separately. Make the bare “15” in Add an activity read “Duration (min)”. Recheck after adding a task and a break. |
| Medium | Each task has a circle for completion and a square for bulk selection. The inactive square outline measured about 1.31:1 against its card in light mode and 1.33:1 in dark mode. | Keep the completion circle visible. Show the square after entering **Select** mode and strengthen its outline. Verify selection cannot complete a task. Preserve accessible names and hit areas. |
| Medium | A long title wraps cleanly on the Tasks card, touches the initials tile on Today and clips in [task details](../../apps/mobile/src/features/task/TaskSheet.tsx). “Waiting for reply” looks like existing state, yet opens a follow-up menu. Cover help and URL fields precede priority and dates. | Add space after the cover, allow the task name to wrap, use **Set a follow-up** and collapse cover options. Test with “Book the car service before the school holidays” and the keyboard up. |
| Medium | “Ask Yatma” competes with the assistant name Cogsworth. The empty chat discusses a storage upgrade. “Ping sync server”, “Export JSONL” and “Training mode” read like admin controls. | Use the chosen assistant name consistently, remove rollout commentary and lead with user intent, e.g. **Export task history** with JSONL as supporting detail. Recheck after renaming the assistant. |
| Low | “Keep in Today” and “Remove activity” share the same green text treatment. | Keep the named confirmation. Give removal a distinct destructive treatment and cancellation a quieter style. Verify cancel and removal independently. |

## Preserve what works

- The dark green Focus player has a clear time display, easy-to-find play and pause controls, and a predictable handoff. I started Mindfulness, watched it count down, finished it and saw Reprioritise ready at 5:00.
- The four labelled tabs, compact calendar shortcuts and wrapping task cards work at phone width. Keep the readable labels when simplifying Today.
- Light and dark surfaces share a recognizable palette. The biggest gains come from changing the order and availability of controls. A new theme would leave the first-use problems intact.

## Evidence and limits

Reviewed remote main `59431fe` in isolated copies, with no Clerk key, model key or connected Worker. The simulator Release build used the two [rehearsed build changes](testflight-2026-12-17.md). Native verification stops at the mandatory folder screen. File selection, grant recovery, VoiceOver, keyboard and the complete installed workflow still need device checks.

**17 selected Playwright journeys passed** covering creation, persistence, search, long text, project cards, offline review, navigation, scheduling, motion and related cases. Additional touch-emulated Chromium sessions at 390 × 844 and 375 × 667 produced the cropped sheets above. They combine independent scenarios. The light and dark square measurements sample the unselected border and adjacent card at (34,132) and (40,132) on the Tasks captures. No outside testers participated.

Local full frames, accessibility snapshots, manifests and the test log are under `artifacts/storyboards/ios-ux-review/`. The three sheets above travel with this review. These captures predate the fixes.

## Implementation ledger

The changes are in the shared checkout. They preserve existing journal formats, saved days, explicit routine choices and never-rest contracts. The build target is a local, signed-out private iOS beta.

| Outcome | Delivered behavior | Evidence and open checks |
| --- | --- | --- |
| First launch | Safe areas, scrolling, shorter Files instructions, a privacy warning and expandable backup advice. An occupied folder prompts for a new one. Permission errors and reconnect guidance distinguish the saved folder by name. | Release simulator and a separate [instrumented run](../images/ios-ux-review/folder-after.png). Component tests simulate cancellation, denial, an occupied folder and retry. Physical Files grants remain open. |
| Plan today | With no key, choose **Pick tasks** or **Set up AI chat**. The guard runs before writing a command. Configured planning displays **Plan my day**. | The [local journey](../images/ios-ux-review/planning-after.png) checks two attempts, zero requests and no saved command after reload. The configured journey uses a mocked provider, a renamed assistant and exactly one request. |
| Local controls | Removed the three Dictate shortcuts. Hide unavailable voice, upload, usage, sync and sign-in actions. Hide unconfigured Gmail when no mailbox is saved. Retain typing, local edits and **Export task history**. | Settings and permission tests, local browser journey, generated plist and configured Gmail browser fixtures. Check the signed app’s long-press menu and actual permission prompts on iPhone. |
| Today and Focus | **Add task** saves directly to Today. **Start in Focus** starts the current item. The accessible name includes the title. The activity form opens on request. Admin opening is optional for anyone without an explicit choice. | The [first-task journey](../images/ios-ux-review/first-task-after.png) creates a long title, starts Focus, cancels, completes and checks the saved result after reload. The release build has no development samples. |
| Time reporting | **Keep open** cancels without a save error. **Complete without logging time** leaves minutes unknown. **Save and complete** records an entered total. The prompt ends after 100 distinct timed completions. Skips contribute no timing sample. | Mutation and Worker tests cover untimed completion, typed minutes, stale writes and persistence. Web review verifies reported time after reopening. The Worker change is local only. |
| Daily controls | Today and chat count tasks, activities, breaks and allocated minutes together. Review labels the task budget separately. Activity removal uses a destructive action and a separate cancellation choice. | Browser journeys exercise the optional routine, a break, separate budget, cancellation and removal. |
| Tasks and detail | **Select** reveals checkboxes. Task names grow across lines. Follow-up and cover settings are explicit actions. | Browser journeys check independent selection and completion, long titles, cover disclosure and disconnected upload. Check the iOS keyboard and VoiceOver on device. |

### Verification details

16 December 2026, macOS, Node 24.24.0, pnpm 11.10.0, Xcode 27.2. This is working-tree evidence. There is no signed candidate yet.

- `pnpm test` passed 705 tests in 132 files. `pnpm typecheck`, `pnpm check:web`, `pnpm check:boundaries`, `pnpm check:features`, `pnpm check:specs` and `git diff --check` passed.
- `pnpm test:web --workers=4` passed all 109 Chromium journeys. Earlier runs exposed stale selectors, focus assertions before controls were enabled and layout measurements during resizing. The final suite waits for those transitions. `pnpm storyboard --workers=3` passed all 12 tagged journeys. Full local frames are in `artifacts/storyboards/2026-12-15T20-09-48.387Z/`. The two linked sheets use synthetic web data.
- A disposable source copy passed frozen install, iOS prebuild and CocoaPods installation with 146 pods including ClerkExpo. The [build settings](testflight-2026-12-17.md#build-fixes-applied-after-the-rehearsal) produced an arm64 Release simulator app, version 0.2.0, minimum iOS 17.0. The unmodified app launched on the iPhone 17e simulator running iOS 26.5 at seven text sizes, including Accessibility XXXL.
- Xcode could build but could not run XCUITest against the installed CoreSimulator 1174.21.0, which predates its required 1215.3.0. A disposable test copy supplied two app-local directories in place of Files and scrolled the actual screen programmatically. The occupied directory retained its original file and contents. The retry created an empty workspace that reopened on relaunch. Reinstalling the uninstrumented build moved the simulator data container, making the saved absolute path stale. Yatma displayed the saved folder name and reconnect action. This verifies the prompt only. A moved directory has a different URI and cannot satisfy the same-folder check.
- The physical checks in [T6](testflight-2026-12-17.md#thursday-execution) are open. Test real Files selection, cancellation and renewal of access to the same folder. Check exactly one task after a cold start, large text, the keyboard, VoiceOver, notifications and the home-screen menu. EAS production signing, Apple access, the final release SHA and the first internal install are still outstanding. No release or distribution was performed.

### Navigation follow-up · 16 December

The [navigation rule](../product.md#home-and-morning-review) applies across the app. Required onboarding and authentication keep their existing gates. Tab roots have no dismissal action. Projects, Contacts, Routines and Settings belong to More on compact layouts. Their leading chevron returns to More even after a direct launch. Pushed details return to the previous screen, including after changing project sections. A contact without history falls back to Contacts. A project or page without history falls back to Projects.

Focus now has a visible **Close** action and returns to the opener without ending a timer. Direct launches fall back to Today. Task details fall back to Tasks. Review, task details and the file reader respect safe areas. Capture keeps its Close control above its scrolling content. The [phone storyboard](../images/ios-ux-review/navigation.png) follows More → Projects → Overview → Projects → More → Focus → More.

The browser checks cover direct links, the four tab roots, compact and wide layouts, the selected tab, a long Capture draft at 568 × 320, and dismissal of the time prompt while Focus stays open. The first full run sent Escape before the prompt took keyboard focus. The test now waits for the active dialog's field. The Capture and nested Focus checks each passed three consecutive times. The iPhone checks in the [TestFlight run sheet](testflight-2026-12-17.md#thursday-execution) remain open. The earlier simulator screenshots predate this follow-up.

Final navigation checks passed on the working tree. `pnpm test:web --workers=4` passed all 113 journeys, `pnpm storyboard --workers=3` passed 13 journeys and `pnpm test` passed 705 tests. Package and browser typechecks, boundary checks, the feature index, spec lint, `git diff --check` and production `expo export --platform ios` passed. This export verifies bundling only.
