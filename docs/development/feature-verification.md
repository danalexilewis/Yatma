---
type: guide
id: development-feature-verification
title: "Feature verification"
status: reference
summary: "Run feature checks, interpret fixture and browser results, and record native and connected acceptance."
tags:
  - yatma
  - testing
  - feature-evidence
---

# Feature verification

## Local checks

Use Node 24, pnpm 11.10.0, OpenSSL, an unused port 8497 and a writable project directory. From the repository root run

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install --only-shell chromium
pnpm test
pnpm -r typecheck
pnpm check:web
pnpm check:boundaries
pnpm check:specs
pnpm check:features
pnpm test:web
```

On clean Linux runners add `--with-deps` to the browser install. For the [local feature journeys](../../e2e/web/local.spec.ts) alone, run `pnpm test:web local.spec.ts` twice. Use `-g 'task edits'` for the opening check. The [runner](../../playwright.config.ts) starts and stops the real Expo HTTPS server, refuses to reuse a running port and confines the local certificate exception to the public key pinned in the Chromium process. No OS trust changes or personal profiles are required. The app uses a fresh browser context per case and its real development store with synthetic seed data. A second context verifies isolation.

If bundling stalls, check port ownership, OpenSSL and the project-local certificate files. If an expected element is missing, inspect the first failure's accessibility snapshot and screenshot under `test-results/`. Confirm the correct viewport and check for a save error before increasing a timeout. Preserve the first result when rerunning. A negative control can replace the last expected title in a temporary copy of the task test with a nonexistent one. Run that copy alone, verify it fails at the reload assertion, remove it and rerun the original. Never reset a personal database to obtain a clean run.

The credentials and sync environment variables are blanked. The missing-key case visits the actual local proxy without a key. Scripted responses replace OpenRouter in the tool and multi-round Undo cases. These cases verify local writes, change reasons, Undo after reload and JSONL file contents. The key test saves synthetic strings and exports without sending a model request. The local profile does not exercise Clerk, real provider quality, OS dialogs or multi-device sync. Use a separate opt-in development session with a disposable, budgeted key for a live round trip. Send one short instruction, inspect one committed task and one reply, check usage and remove the key.

## Annotated E2E storyboards

For a PR that changes a multi-step web interaction, show one storyboard per affected journey under **Screenshots**. Use a fresh local profile and synthetic data. The sheet pairs each action with the state the test observed. Orange marks the control and actual pointer position. Green marks the checked result. Keep a full-screen capture alongside the sheet when layout or navigation matters.

Run the [storyboard script](../../scripts/storyboard.mjs) after the local setup above.

```sh
pnpm storyboard
pnpm storyboard review-drag.spec.ts
pnpm storyboard --render path/to/manifest.json
```

The first command runs all tagged cases, the second selects a spec and the third rebuilds an existing sheet without opening the app. The command prints absolute PNG paths under `artifacts/storyboards/<run>/<test>/storyboard/`. Each folder has full viewport PNGs, a JSON manifest and the cropped, annotated `storyboard.png`. Ordinary `pnpm test:web` runs the same clicks and assertions without recording. A failing run exits before rendering. Inspect the Playwright error context and any partial frames in that run.

### Add a journey

Use the [Playwright helper](../../e2e/web/storyboard.ts) in the existing test. Mark the test with `@storyboard`, set the viewport, prepare the fixture, and wait for a stable starting state. Use one storyboard per case. The [task flow](../../e2e/web/review-drag.spec.ts) and [phone flow](../../e2e/web/workspace-navigation.spec.ts) are runnable examples.

```ts
import { expect, test } from "@playwright/test";
import { storyboard } from "./storyboard";

test("skip a break", { tag: "@storyboard" }, async ({ page }) => {
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await page.goto("/today");
  const rest = button("Open details: Break");
  await storyboard(page, "Skip a break", async (click) => {
    await click(button("Insert break"), "Insert a break", "The break appears", rest);
    await click(button("Remove Break from today"), "Click −", "Confirm the skip", button("Skip break"));
    await click(button("Skip break"), "Skip the break", "Three items remain",
      page.getByText("Your stack · 3"), async () => {
        await expect(rest).toHaveCount(0);
      });
  });
});
```

- Name the action and its visible consequence in plain language. Prefer two to eight steps. Split longer flows at a meaningful boundary.
- The fourth argument is a unique result locator. The helper asserts visibility and marks it on the right. Use the optional fifth argument for additional checks, especially disappearance, changed values or navigation. Keep persistence checks after the flow.
- Use top-level page clicks. Drag, keyboard, iframe and native gestures need their own evidence. The phone example is a narrow Chromium viewport. A screenshot cannot establish timing, persistence or native behavior.
- Inspect the sheet and original frames before sharing. Check the ring, target, result and captions. Fix and rerun stale or misleading captures. Caption edits can be rendered from the manifest. Never change coordinates or results to imply different behavior.
- Publish only approved synthetic images with durable links. Keep raw frames and manifests local. Record the tested revision, command and any gaps in the PR.

## Conversation screenshots

Run `pnpm test:web e2e/web/conversation.spec.ts` with the same local setup. Inspect `test-results/conversation-*/` before a new run replaces it. Each activity has entry, draft and result images at 390, 744 and 1280 CSS pixels. Compare the held frames with entry, then hover and placement. Check the five-task view after cancellation and the dark phone view. The web job retains these synthetic PNGs for seven days even when the tests pass.

The two [action row baselines](../../e2e/web/conversation.spec.ts-snapshots/) use macOS Chromium. Inspect the expected image, actual image and diff before intentionally refreshing either baseline. Other operating systems check the action geometry and capture the rendered page. The tablet drag uses Chromium touch emulation. Physical input and native builds still need separate checks.

## Evidence rules

Keep [the index](../feature-index.md) current alongside the code. Give each ID and surface one row, link source, a named focused assertion and an E2E case where present, then add the score and next gap. The [rubric](../plans/feature-audit.md#proposed-scoring-v1) caps unrun evidence. A named assertion may support several outcomes only when it actually observes each one. Update the summary and run record together. The checker verifies structure. Review whether assertions justify the claimed behavior separately.

Record date, commit or source fingerprint, build identifier, OS and device, command, preconditions, substitutions, first result, retry result and redacted artifact link. Separate failures, skips, absent automation and blocked gates. Use only synthetic data for screenshots. Keep tokens, raw voice, email, cookies and exported journals out of artifacts. The [web job](../../.github/workflows/ci.yml) is informational pending clean hosted repeats. Native and connected checks run separately.

## Device checks

Start with the [Maestro guide](../../e2e/native/README.md). Repeat the task journey on iOS and Android. On each physical platform check gestures, Back or sheet dismissal, keyboard focus and reduced motion in both states. Record elapsed time for play, pause, lock, resume, overtime, extension, breaks, and completion from chat. Compare actual intervals after relaunch. Test notification denial, grant, cancellation on pause and switching accounts. Check for no automatic completion. Interrupt ambience with a short dictated task, verify transcript and one send, then repeat with permission denied, an empty recording and the binding unavailable. Check audio resumes only for the current account. Discard recordings.

For [phone notifications](../product.md#phone-notifications) use a fresh test workspace.
Check that opening Settings leaves all three switches off without prompting.
Enable only Focus timers and start a one-minute activity. Background the app.
Check the lock screen for a generic alert, open it and confirm Focus still
shows the running activity. Deny access in phone settings, return to Yatma and
check the recovery link. Restore access and check the warning disappears.
Test an early review, a standalone expectation and matching review and
expectation times. Expect no review alert, one alert opening Waiting for,
and one combined alert opening Today respectively. Repeat after relaunch.

For a stored reply, paste into a second field, compare exact Unicode and newlines, then deny access and retry. Check a long .md and .txt file in the reader and in a receiving app, including the final line. Verify a later revision leaves the old snapshot intact. Repeat in a browser with real downloaded files. Check legacy messages and verify an image request creates no page. A mocked file writer or a JSONL download cannot establish these results.

## Connected checks

Use two synthetic users, each with their own disposable personal Worker and independent clients. See the [store run sheet](app-store-release.md) for candidate checks. Start with [public HTTPS and WSS checks](../../e2e/service/README.md). Check Clerk sign-in, expiry, sign-out and switching accounts with a request in flight. Confirm each case returns only that user's results. Follow [image setup](cloudflare-images.md) for picker, second-client reads, foreign, malformed and oversized input, then restart the Worker and check search and journal recovery. Keep runtime and public-host results separate.

1. Follow the [integrated scenario](../plans/private-alpha.md#integrated-acceptance-scenario). Reorder offline, restart, edit from another client, reconnect and compare sequence numbers, outbox, receipt count and both views. Include overlapping timers, concurrent Today assembly, old readers and a failed storage write. Preserve later fields on Undo.
2. Save, replace and remove a disposable account key. Inspect status-only responses, usage and cap rejection. Create, edit, invoke, delete and undo a skill. Detach during repeated model edits, recover one reply and all reasons, then Stop a different turn. Check approved methods, wrap-up, brief, handbook and context before and after Undo. Open an existing curated page, edit, reload, restore and use Ask about this. Check its exact ID in the draft.
3. Use a [dedicated inbox](gmail.md). Exercise denied, expired, replayed and wrong-account callbacks. Import multiple pages twice and change a source revision. Verify no task until explicit selection. Check mark read, dismiss, defer, stale rollback, offline selection, Undo and disconnect retry. With clients closed, restart the object and check one invitation on sync, including paused, missed and DST dates.
4. Verify usage and ping, parse every exported line, then test deletion only on disposable staging identities. Interrupt external cleanup, check visible retry, blocked callbacks and uploads, and repeat to completion. Confirm the original journal, private objects, provider key and Gmail access are gone and another account is unchanged.
