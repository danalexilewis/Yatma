import { storyboard } from "./storyboard";
import { expect, test, type Page } from "@playwright/test";
import { foldEvents } from "../../packages/core/src/index.ts";
import { scheduleToday } from "./task-rows";

test("tab titles stay accessible and empty review uses only an inbox icon", async ({
  page,
}, info) => {
  for (const [path, title] of [
    ["chat", "Cogsworth"],
    ["tasks", "Tasks"],
    ["today", "Today"],
  ] as const) {
    await page.goto("/" + path);
    for (const width of [320, 390, 744, 768, 769, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      const heading = page.getByRole("heading", { name: title, exact: true });
      await expect(heading).toHaveCount(1);
      await expect
        .poll(async () =>
          heading.evaluate(
            (node) => node.closest('[role="heading"]')!.getBoundingClientRect().width > 1,
          ),
        )
        .toBe(width > 768);
      if (path === "chat") {
        await expect(page.getByLabel("Review inbox")).toBeVisible();
        await expect(page.getByText(/Needs review|Review \(0\)/)).toHaveCount(0);
      }
      if (width === 320 || width === 1280)
        await page.screenshot({ path: info.outputPath(path + "-" + width + ".png") });
    }
  }
});

// Seed only the state that cannot be created through the offline UI anymore.
async function seedConversation(page: Page, fixture: "backlog" | "today" | "gmail" | "replies") {
  await page.goto("/chat");
  await expect(page.getByLabel("Message Cogsworth")).toBeVisible();
  const stored = await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const folders = await root.getDirectoryHandle("workspaces");
    const personal = await folders.getDirectoryHandle("personal");
    const meta = await personal.getDirectoryHandle(".yatma");
    const state = await meta.getFileHandle("state.json");
    return (await state.getFile()).text();
  });
  const history = JSON.parse(stored);
  const folded = foldEvents(history.events);
  const welcome = [...folded.tasks.values()].find((task) => task.title === "Welcome to Yatma");
  if (fixture === "replies") {
    // Simulate two provider receipts on the thread the user linked in the preceding session.
    const anchor = folded.reviewItems.get("review:gmail:quote")!;
    expect(anchor.taskId).toBeTruthy();
    const now = await page.evaluate(() => Date.now());
    for (const n of [1, 2]) {
      const at = new Date(now - (3 - n) * 3600000).toISOString();
      history.events.push({
        v: 1,
        id: "01JBAAAAAABBBBBBBBBBBBBBB" + n,
        type: "review.received",
        at,
        by: { kind: "user", deviceId: "fixture" },
        item: {
          ...anchor,
          id: "review:gmail:reply" + n,
          sourceId: "reply" + n,
          gmailMatched: true,
          gmailInternalDate: String(Date.parse(at)),
          receivedAt: at,
          updatedAt: at,
          disposition: "pending",
          reason: null,
          revisitOn: null,
          seenAt: null,
          sourceText: n === 1 ? "We have revised the quote." : "Can you confirm today?",
        },
      });
    }
  } else if (fixture === "gmail") {
    const at = await page.evaluate(() => new Date().toISOString());
    const item = {
      id: "review:gmail:quote",
      taskId: null,
      source: "gmail",
      sourceId: "quote",
      gmailThreadId: "supplier-thread",
      gmailInternalDate: String(Date.parse(at)),
      sourceRevision: "1",
      title: "Renew supplier quote",
      sourceText: "Our quote expires Friday.",
      sourceUrl: "https://mail.google.com/mail/u/0/#inbox/123",
      receivedAt: at,
      updatedAt: at,
      disposition: "pending",
      reason: null,
      revisitOn: null,
      seenAt: null,
    };
    const event = {
      v: 1,
      id: "01JBAAAAAABBBBBBBBBBBBBBBB",
      type: "review.received",
      at,
      by: { kind: "user", deviceId: "fixture" },
      item,
    };
    history.events.push(event);
  } else {
    const baseline = [welcome];
    const checkpoint = {
      messageId: "review_fixture",
      scope: fixture,
      baseline,
      tasks: baseline,
      session: null,
      original: null,
    };
    history.meta["conversation-draft-v1:null"] = JSON.stringify(checkpoint);
  }
  await page.evaluate(
    async ({ stored, updated }) =>
      navigator.locks.request("yatma:database-operation", async () => {
        const root = await navigator.storage.getDirectory();
        const folders = await root.getDirectoryHandle("workspaces");
        const personal = await folders.getDirectoryHandle("personal");
        const meta = await personal.getDirectoryHandle(".yatma");
        const state = await meta.getFileHandle("state.json");
        if ((await (await state.getFile()).text()) !== stored) throw Error("Fixture changed");
        const writer = await state.createWritable();
        await writer.write(updated);
        await writer.close();
      }),
    { stored, updated: JSON.stringify(history) },
  );
  await page.reload();
}

test("a staged review survives reload and discard leaves its task intact", async ({ page }) => {
  await seedConversation(page, "backlog");
  await page.getByLabel("Task title: Welcome to Yatma", { exact: true }).fill("Review this later");
  await expect(page.getByText("Confirm changes")).toBeVisible();
  // The draft is saved asynchronously after React publishes the edited title.
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const root = await navigator.storage.getDirectory();
        const folders = await root.getDirectoryHandle("workspaces");
        const personal = await folders.getDirectoryHandle("personal");
        const meta = await personal.getDirectoryHandle(".yatma");
        const state = await meta.getFileHandle("state.json");
        return JSON.parse(await (await state.getFile()).text()).meta["conversation-draft-v1:null"];
      }),
    )
    .toContain("Review this later");
  await page.reload();
  await expect(page.getByLabel("Task title: Review this later")).toBeVisible();
  await page.getByLabel("Cancel activity").click();
  await page.getByText("Discard changes").click();
  await expect(page.getByLabel("Message Cogsworth")).toBeVisible();
  await page.goto("/tasks");
  await expect(page.getByLabel("Open task: Welcome to Yatma")).toBeVisible();
});

test("a saved Today review can finish and reopen its receipt from history", async ({ page }) => {
  await page.goto("/tasks");
  await scheduleToday(page, "Welcome to Yatma");
  await seedConversation(page, "today");
  await page.getByLabel("Complete Welcome to Yatma", { exact: true }).click();
  await page.getByLabel("Cancel activity").click();
  await page.getByText("Keep editing").click();
  await expect(page.getByLabel("Reopen Welcome to Yatma")).toBeVisible();
  await page.getByText("Confirm changes").click();
  await page.getByLabel("Actual minutes for Welcome to Yatma").fill("5");
  await page.getByRole("button", { name: "Save and complete" }).click();
  await expect(page.getByLabel("Message Cogsworth")).toBeVisible();
  await page.reload();
  await expect(page.getByText("0 tasks · 0 activities · 0 min")).toBeVisible();
  await page.getByLabel(/^Today summary,/).click();
  await page.getByLabel("Task list for Today").click();
  await expect(page.getByText("To do → Done")).toBeVisible();
});

test("Choose Today links a Gmail update and returns focus to its bubble", async ({ page }) => {
  await seedConversation(page, "gmail");
  await page.getByLabel("Review 1 item").click();
  await page.getByLabel("Reason for reviewing Renew supplier quote").fill("Follow up");
  await page.getByText("Choose Today", { exact: true }).click();
  await expect(page.getByLabel("Review inbox")).toBeAttached();
  await page.getByLabel("Close review", { exact: true }).click();
  const bubble = page.getByLabel("Updates from Cogsworth for Renew supplier quote");
  await expect(page.getByLabel("Close review", { exact: true })).toHaveCount(0);
  await bubble.focus();
  await expect(bubble).toBeFocused();
  await bubble.press("Enter");
  await expect(page.getByLabel("Task name")).toHaveValue("Renew supplier quote");
  await expect(page.getByRole("heading", { name: "Updates from Cogsworth" })).toBeInViewport();
  await expect(page.getByText("Our quote expires Friday.", { exact: true })).toBeInViewport();
  await expect(page.getByRole("link", { name: "Open original email" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(bubble).toBeFocused();
});

test("Link to task attaches imported mail to existing work without scheduling it", async ({
  page,
}) => {
  await seedConversation(page, "gmail");
  await page.getByLabel("Review 1 item").click();
  await page.getByText("Link to task", { exact: true }).click();
  await page.getByLabel("Search open tasks").fill("Welcome to Yatma");
  await page.getByRole("button", { name: /^Welcome to Yatma/ }).click();
  await expect(page.getByText("Decision saved.")).toBeVisible();
  await page.getByLabel("Close review", { exact: true }).click();
  await expect(page.getByText("0 tasks · 0 activities · 0 min")).toBeVisible();
  await page.goto("/tasks");
  await scheduleToday(page, "Welcome to Yatma");
  await page.goto("/today");
  const planned = page.getByLabel("Open details: Welcome to Yatma");
  await expect(planned).toContainText("New email");
  await expect(planned).toHaveCount(1);
  await expect(page.getByLabel("Review Welcome to Yatma", { exact: true })).toHaveCount(0);
  await planned.click();
  await expect(page.getByText("Our quote expires Friday.", { exact: true })).toBeInViewport();
  await page.goto("/chat");
  await page.getByLabel("Updates from Cogsworth for Welcome to Yatma").click();
  await expect(page.getByText("Our quote expires Friday.", { exact: true })).toBeInViewport();
});

test("two overnight replies replace a follow-up with one suggestion for the linked task", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date(2026, 11, 14, 10));
  await seedConversation(page, "gmail");
  await page.getByLabel("Review 1 item").click();
  await page.getByText("Link to task", { exact: true }).click();
  await page.getByLabel("Search open tasks").fill("Welcome to Yatma");
  await page.getByRole("button", { name: /^Welcome to Yatma/ }).click();
  await expect(page.getByText("Decision saved.")).toBeVisible();
  await page.getByLabel("Close review", { exact: true }).click();
  await page.goto("/today");
  const row = page.getByLabel("Review Welcome to Yatma", { exact: true });
  await expect(row).toContainText("New email");
  await row.click();
  await page.getByRole("button", { name: "Set a follow-up" }).click();
  await page.getByRole("radio", { name: "Follow up in 2 weeks" }).click();
  await expect(page.getByText(/Waiting for reply · Follow up 2026-12-28/).last()).toBeVisible();
  await page.getByRole("dialog", { name: "Task details" }).getByLabel("Close task details").click();
  await expect(page).toHaveURL(/\/today$/);
  await expect(row).toHaveCount(0);

  await page.clock.setFixedTime(new Date(2026, 11, 15, 9));
  await seedConversation(page, "replies");
  await page.goto("/today");
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("2 new replies");
  await page.screenshot({ path: test.info().outputPath("replies.png"), animations: "disabled" });
  await page.getByRole("button", { name: "Review today's tasks" }).click();
  await expect(page.getByText("No tasks planned for today.")).toBeVisible();
  await row.click();
  await expect(page.getByText("Can you confirm today?")).toBeInViewport();
  await expect(page.getByText("We have revised the quote.")).toBeVisible();
  await expect(page.getByText("Our quote expires Friday.")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByLabel("Add Welcome to Yatma to today").click();
  await page.getByRole("button", { name: "Add to end", exact: true }).click();
  await expect(row).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Welcome to Yatma", exact: true })).toHaveCount(1);
  await page.reload();
  await expect(page.getByLabel("Open details: Welcome to Yatma")).toHaveCount(1);
  await expect(row).toHaveCount(0);
});

test("Today shows every scheduled task on entry, reload and both offline list commands", async ({
  page,
  context,
}, info) => {
  const longTitle = "Book the meeting room for the longer planning session with the design team";
  await page.goto("/tasks");
  await page.getByRole("button", { name: "Add task", exact: true }).click();
  await page.getByLabel("New task title").fill(longTitle);
  await page.getByLabel("Create task", { exact: true }).click();
  for (const title of [
    longTitle,
    "Welcome to Yatma",
    "Pick a task for today",
    "Choose a task for Today and open focus mode",
  ]) {
    await scheduleToday(page, title);
  }
  await page.goto("/chat");
  await expect(page.getByRole("button", { name: /^Open task: / })).toHaveCount(0);
  await page.getByRole("link", { name: "Open Today", exact: true }).click();
  const rows = page.getByRole("link", { name: /^Open details: / });
  await expect(rows).toHaveCount(4);
  await page.reload();
  await expect(rows).toHaveCount(4);
  await context.setOffline(true);
  for (const command of ["/list", "/list today"]) {
    await page.getByRole("link", { name: "Cogsworth", exact: true }).click();
    const composer = page.getByLabel("Message Cogsworth");
    await expect(composer).toHaveValue("");
    await composer.fill(command);
    await page.getByLabel("Send", { exact: true }).click();
    await expect(page).toHaveURL(/\/today$/);
    await expect(page.getByRole("heading", { name: "Today", exact: true })).toHaveCount(1);
    await expect(rows).toHaveCount(4);
  }
  const row = page.getByLabel("Open details: " + longTitle);
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    for (const width of [390, 744, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(async () => {
        await row.scrollIntoViewIfNeeded();
        await expect(row).toBeInViewport({ ratio: 0.95, timeout: 1000 });
      }).toPass({ timeout: 5000 });
      await page.screenshot({ path: info.outputPath(`today-${colorScheme}-${width}.png`) });
    }
  }
  await row.click();
  await expect(page.getByLabel("Task name")).toHaveValue(longTitle);
});

test("dragging a task to a quadrant stages the placement", async ({ page }, info) => {
  await page.setViewportSize({ width: 744, height: 1024 });
  await page.goto("/chat");
  await page.getByLabel("Message Cogsworth").fill("/eisenhower");
  await page.getByLabel("Send", { exact: true }).click();
  const card = page.getByLabel(/^Drag .* to a quadrant$/).first();
  const cell = page.getByLabel(/^Place .* in Urgent & important$/).first();
  await expect(cell).toBeVisible();
  await page.screenshot({ path: info.outputPath("matrix.png") });
  await card.dragTo(cell);
  await expect(page.getByText("Confirm changes")).toBeVisible();
  await page.getByText("Confirm changes").click();
  await expect(page.getByLabel(/^Eisenhower summary,/)).toBeVisible();
});

test("dragging a rank grip changes order and Undo restores it", async ({ page }) => {
  await page.goto("/chat");
  await page.getByLabel("Message Cogsworth").fill("/rank");
  await page.getByLabel("Send", { exact: true }).click();
  const grips = page.getByLabel(/^Drag to reorder /);
  await expect(grips.nth(1)).toBeVisible();
  const first = await grips.first().getAttribute("aria-label");
  await grips.first().dragTo(grips.nth(1));
  await expect(grips.nth(1)).toHaveAttribute("aria-label", first!);
  await page.getByText("Undo last move").click();
  await expect(grips.first()).toHaveAttribute("aria-label", first!);
});

for (const [width, height] of [
  [1280, 900],
  [744, 1024],
] as const) {
  test(`Eisenhower follows a held pointer and saves the exact task at ${width}`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height });
    await page.goto("/chat");
    await page.getByLabel("Message Cogsworth").fill("/eisenhower");
    await page.getByLabel("Send", { exact: true }).click();
    const card = page.getByLabel("Drag Welcome to Yatma to a quadrant");
    await expect(card).toBeInViewport();
    const shot = (name: string) =>
      page.screenshot({ path: info.outputPath(name + ".png"), animations: "disabled" });
    await expect(page.getByRole("heading", { name: "Eisenhower" })).toBeFocused();
    await expect(page.getByLabel("Current activity")).toHaveCSS("outline-style", "none");
    const actions = page.getByLabel("Cancel activity").locator("..");
    await expect(actions).toHaveCSS("opacity", "1");
    await expect(actions).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await shot("entry");
    if (width === 744 && process.platform === "darwin") {
      await expect(actions).toHaveScreenshot("activity-finish.png");
    }
    const initial = (await card.boundingBox())!;
    const start = { x: initial.x + 40, y: initial.y + 20 };
    const cancel = page.getByLabel("Cancel activity");
    const dock = (await cancel.boundingBox())!;
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    for (const [dx, dy] of [
      [24, 24],
      [68, 75],
      [18, 50],
    ] as const) {
      await page.mouse.move(start.x + dx, start.y + dy, { steps: 6 });
      await shot("held-" + dy);
      const box = (await card.boundingBox())!;
      expect(Math.abs(box.y - initial.y - dy)).toBeLessThanOrEqual(4);
      expect(Math.abs(box.x - initial.x - dx)).toBeLessThanOrEqual(4);
    }
    const cell = page.getByLabel("Place Welcome to Yatma in Urgent & important", { exact: true });
    const dest = (await cell.boundingBox())!;
    await page.mouse.move(dest.x + 42, dest.y + 35, { steps: 10 });
    await shot("hover");
    await page.mouse.up();
    await expect(page.getByLabel("Inspect Urgent & important stack, 1 tasks")).toBeVisible();
    await expect(page.getByText("1 placed · 2 left · 1 changed")).toBeVisible();
    await shot("placed");
    if (width === 744 && process.platform === "darwin") {
      await expect(actions).toHaveScreenshot("activity-confirm.png");
    }
    expect((await cancel.boundingBox())!.x).toBeCloseTo(dock.x, 0);
    await page.getByText("Confirm changes").click();
    const receipt = page.getByLabel(/^Eisenhower summary,/);
    await expect(receipt).toBeVisible();
    await page.reload();
    await receipt.click();
    await page.getByLabel("Task list for Eisenhower").click();
    await expect(
      page.getByText("Welcome to Yatma", { exact: true }).locator("..").getByText("Do"),
    ).toBeVisible();
  });
}

test("keyboard focus stays local and interrupted drags do not place tasks", async ({
  page,
}, info) => {
  await page.goto("/chat");
  const composer = page.getByLabel("Message Cogsworth");
  await composer.fill("/eisenhower");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await page.keyboard.press("Shift");
  const heading = page.getByRole("heading", { name: "Eisenhower" });
  await expect(heading).toBeFocused();
  await expect(heading).toHaveCSS("outline-style", "solid");
  await expect(page.getByLabel("Current activity")).toHaveCSS("outline-style", "none");
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Next task")).toBeFocused();
  await expect(page.getByLabel("Next task")).toHaveCSS("outline-style", "solid");
  await page.screenshot({ path: info.outputPath("keyboard.png") });
  const card = page.getByLabel("Drag Welcome to Yatma to a quadrant");
  const start = (await card.boundingBox())!;
  const doCell = (await page
    .getByLabel("Place Welcome to Yatma in Urgent & important")
    .boundingBox())!;
  const schedule = (await page
    .getByLabel("Place Welcome to Yatma in Important, not urgent")
    .boundingBox())!;
  for (const mode of ["escape", "gap", "outside", "capture"]) {
    await page.mouse.move(start.x + 24, start.y + 24);
    await page.mouse.down();
    await page.mouse.move(doCell.x + 70, doCell.y + 60, { steps: 6 });
    await expect(page.getByText(/Release to place in Do/)).toBeVisible();
    if (mode === "escape") await page.keyboard.press("Escape");
    if (mode === "capture") await card.evaluate((el) => el.releasePointerCapture(1));
    if (mode === "gap")
      await page.mouse.move((doCell.x + doCell.width + schedule.x) / 2, doCell.y + 60);
    if (mode === "outside") await page.mouse.move(start.x, start.y - 15);
    await page.mouse.up();
    await expect(page.getByText("0 placed · 3 left · 0 changed")).toBeVisible();
    await expect(page.getByText("Discard this activity?")).toHaveCount(0);
    await expect.poll(async () => (await card.boundingBox())!.y).toBeCloseTo(start.y, 0);
  }
  await page.keyboard.press("Escape");
  await page.getByText("Keep editing").click();
  for (const label of [
    "Important, not urgent",
    "Urgent, not important",
    "Neither urgent nor important",
    "Urgent & important",
  ]) {
    await card.dragTo(page.getByLabel("Place Welcome to Yatma in " + label, { exact: true }));
    await expect(page.getByLabel("Inspect " + label + " stack, 1 tasks")).toBeVisible();
    await page.getByLabel("Undo last change").click();
    await expect(page.getByText("0 placed · 3 left · 0 changed")).toBeVisible();
  }
  await page.getByLabel("Place Welcome to Yatma in Urgent & important").press("Enter");
  await page.getByLabel("Place Pick a task for today in Urgent & important").click();
  await page.getByLabel("Inspect Urgent & important stack, 2 tasks").click();
  await page.getByLabel("Move Welcome to Yatma", { exact: true }).click();
  await card.dragTo(page.getByLabel("Place Welcome to Yatma in Important, not urgent"));
  await expect(page.getByLabel("Inspect Urgent & important stack, 1 tasks")).toBeVisible();
  await expect(page.getByLabel("Inspect Important, not urgent stack, 1 tasks")).toBeVisible();
  await expect(page.getByText("2 placed · 1 left · 2 changed")).toBeVisible();
  await page.getByLabel("Cancel activity").click();
  await page.getByText("Discard changes").click();
  await expect(composer).toBeFocused();
  await composer.fill("/eisenhower");
  await page.getByLabel("Send", { exact: true }).click();
  await expect(page.getByText("0 placed · 3 left · 0 changed")).toBeVisible();
});

for (const [command, title] of [
  ["/eisenhower", "Eisenhower"],
  ["/rank", "Rank"],
  ["/importance", "Importance"],
  ["/cards", "Card pick"],
] as const) {
  test(
    `activity screenshots and saved result for ${title}`,
    { tag: command === "/cards" ? "@storyboard" : [] },
    async ({ page }, info) => {
      await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "light" });
      if (command === "/cards") {
        await page.goto("/tasks");
        await page.getByLabel("Open task: Welcome to Yatma").click();
        const notes = page.getByLabel("Task description");
        await notes.fill("Review the sample project, then choose a first task for today.");
        await notes.blur();
        await expect(page.getByText("Description saved", { exact: true })).toBeVisible();
        await page.setViewportSize({ width: 320, height: 568 });
      }
      await page.goto("/chat");
      const composer = page.getByLabel("Message Cogsworth");
      await composer.fill(command);
      await page.getByLabel("Send", { exact: true }).click();
      const activity = page.getByLabel("Current activity");
      await expect(activity.getByRole("heading", { name: title })).toBeFocused();
      await expect(composer).toHaveCount(0);
      async function capture(state: string) {
        for (const [width, height] of [
          [320, 568],
          [390, 844],
          [744, 1024],
          [1280, 900],
        ] as const) {
          await page.setViewportSize({ width, height });
          await page.evaluate(async () => {
            await document.fonts.ready;
            await new Promise((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(resolve)),
            );
          });
          const cancel = page.getByLabel("Cancel activity");
          if (command === "/cards" && state !== "result") {
            const choices = activity.getByRole("button", { name: /^More important: / });
            await expect(choices).toHaveCount(2);
            if (width === 1280 && state === "entry") {
              await expect(choices.last()).toContainText("Review the sample project");
              await expect(choices.last()).toContainText("Sample project");
            }
            for (const choice of await choices.all()) {
              await expect(choice).toBeInViewport({ ratio: 1 });
            }
          }
          if (state !== "result") {
            await expect(page.getByLabel(/Jump to latest/)).toHaveCount(0);
            await expect(cancel).toBeInViewport();
            const box = (await cancel.boundingBox())!;
            expect(box.width).toBeGreaterThanOrEqual(48);
            const primary = (await page
              .getByRole("button", { name: /^(Finish|Confirm changes)$/ })
              .boundingBox())!;
            expect(primary.x - box.x - box.width).toBeCloseTo(8, 0);
            expect(primary.height).toBeGreaterThanOrEqual(48);
            expect(primary.x + primary.width).toBeLessThanOrEqual(width);
          }
          await page.screenshot({
            path: info.outputPath(width + "-" + state + ".png"),
            animations: "disabled",
          });
        }
      }
      await capture("entry");
      await page.setViewportSize({ width: 320, height: 568 });
      if (command === "/eisenhower")
        await page.getByLabel("Place Welcome to Yatma in Important, not urgent").click();
      else if (command === "/rank") await page.getByLabel("Move Welcome to Yatma down").click();
      else if (command === "/importance") await page.getByLabel("High", { exact: true }).click();
      else if (command === "/cards") {
        const choices = activity.getByRole("button", { name: /^More important: / });
        await expect(choices).toHaveCount(2);
        for (const choice of await choices.all()) await expect(choice).toBeInViewport({ ratio: 1 });
        const [top, bottom] = await Promise.all([
          choices.first().boundingBox(),
          choices.last().boundingBox(),
        ]);
        expect(top!.x).toBeCloseTo(bottom!.x, 0);
        expect(top!.width).toBeCloseTo(bottom!.width, 0);
        expect(top!.y + top!.height).toBeLessThan(bottom!.y);
        const finish = (await page
          .getByRole("button", { name: "Finish", exact: true })
          .boundingBox())!;
        expect(bottom!.y + bottom!.height).toBeLessThan(finish.y);
        expect(finish.width).toBeLessThan(110);
        await expect(page.getByText(/Only finished comparisons/)).toHaveCount(0);
        const feedback = page.getByText(/✓ .* selected/);
        await storyboard(page, "Choose between two tasks", async (click) => {
          await click(
            choices.first(),
            "Pick the task that matters more",
            "The board records the pick",
            feedback,
          );
        });
      }
      await expect(page.getByText("Confirm changes")).toBeVisible();
      await capture("draft");
      await page.getByLabel("Cancel activity").click();
      await page.getByText("Keep editing").click();
      await page.getByText("Confirm changes").click();
      await expect(composer).toBeVisible();
      await page.reload();
      const receipt = page.getByLabel(title + " summary,");
      await expect(receipt).toBeVisible();
      await capture("result");
      await receipt.click();
      await page.getByLabel("Task list for " + title).click();
      if (command === "/rank" || command === "/cards")
        await expect(
          page
            .getByText("Welcome to Yatma", { exact: true })
            .locator("..")
            .getByText(/→ #2$/),
        ).toBeVisible();
      else
        await expect(
          page
            .getByText("Welcome to Yatma", { exact: true })
            .locator("..")
            .getByText(command === "/importance" ? "High" : "Schedule"),
        ).toBeVisible();
    },
  );
}

test.describe("tablet touch", () => {
  test.use({ hasTouch: true, viewport: { width: 744, height: 1024 } });
  test("a touch drag follows the finger, cancels and can be retried", async ({ page }, info) => {
    await page.goto("/chat");
    await page.getByLabel("Message Cogsworth").fill("/eisenhower");
    await page.getByLabel("Send", { exact: true }).tap();
    const card = page.getByLabel("Drag Welcome to Yatma to a quadrant");
    await expect(card).toBeInViewport();
    const client = await page.context().newCDPSession(page);
    const from = (await card.boundingBox())!;
    const to = (await page
      .getByLabel("Place Welcome to Yatma in Neither urgent nor important")
      .boundingBox())!;
    for (const type of ["touchCancel", "touchEnd"] as const) {
      await client.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [{ x: from.x + 24, y: from.y + 24 }],
      });
      await client.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: to.x + 40, y: to.y + 64 }],
      });
      await expect
        .poll(async () => Math.abs((await card.boundingBox())!.y - to.y - 40))
        .toBeLessThanOrEqual(4);
      await expect(page.getByText(/Release to place in Eliminate/)).toBeVisible();
      await page.screenshot({ path: info.outputPath("touch-held.png") });
      await client.send("Input.dispatchTouchEvent", { type, touchPoints: [] });
      if (type === "touchCancel")
        await expect.poll(async () => (await card.boundingBox())!.y).toBeCloseTo(from.y, 0);
    }
    await expect(
      page.getByLabel("Inspect Neither urgent nor important stack, 1 tasks"),
    ).toBeVisible();
    await expect(page.getByText("1 placed · 2 left · 1 changed")).toBeVisible();
  });
});

test("five-task matrix after cancellation keeps its drag aligned through scrolling", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 800, height: 1080 });
  await page.goto("/tasks");
  await page.getByRole("button", { name: "Add task", exact: true }).click();
  for (const title of [
    "Check the budget",
    "Book the meeting room for the longer planning session with the design team",
  ]) {
    await page.getByLabel("New task title").fill(title);
    await page.getByLabel("Create task", { exact: true }).click();
    await expect(page.getByLabel("Open task: " + title)).toBeVisible();
  }
  await page.goto("/chat");
  async function openBoard() {
    await page.getByLabel("Message Cogsworth").fill("/eisenhower");
    await page.getByLabel("Send", { exact: true }).click();
    await expect(page.getByText("0 placed · 5 left · 0 changed")).toBeVisible();
    await expect(page.getByLabel("Cancel activity").locator("..")).toHaveCSS("opacity", "1");
  }
  await openBoard();
  await page.getByLabel("Cancel activity").click();
  await page.getByText("Discard changes").click();
  await openBoard();
  await page.screenshot({ path: info.outputPath("five-tasks.png") });
  await page.setViewportSize({ width: 1280, height: 570 });
  const card = page.getByLabel("Drag Welcome to Yatma to a quadrant");
  await card.scrollIntoViewIfNeeded();
  const from = (await card.boundingBox())!;
  await page.mouse.move(from.x + 45, from.y + 20);
  await page.mouse.down();
  await page.mouse.move(from.x + 90, from.y + 90, { steps: 6 });
  const cell = page.getByLabel("Place Welcome to Yatma in Urgent, not important");
  const before = (await cell.boundingBox())!;
  await page.mouse.wheel(0, 340);
  await expect.poll(async () => (await cell.boundingBox())!.y).toBeLessThan(before.y - 100);
  await expect.poll(async () => (await card.boundingBox())!.y).toBeCloseTo(from.y + 70, 0);
  const target = (await cell.boundingBox())!;
  await page.mouse.move(target.x + 50, target.y + 78, { steps: 8 });
  await expect(page.getByText(/Release to place in Delegate/)).toBeVisible();
  await page.mouse.up();
  await expect(page.getByLabel("Inspect Urgent, not important stack, 1 tasks")).toBeVisible();
  await page.getByText("Confirm changes").click();
  await expect(page.getByLabel(/^Eisenhower summary,/)).toBeVisible();
  await page.reload();
  await page.getByLabel("Message Cogsworth").fill("/eisenhower");
  await page.getByLabel("Send", { exact: true }).click();
  await page.getByLabel("Inspect Urgent, not important stack, 1 tasks").click();
  await page.getByLabel("Move Welcome to Yatma", { exact: true }).click();
  await page.getByLabel("Place Welcome to Yatma in Important, not urgent").click();
  await page.getByText("Confirm changes").click();
  const snapshots = page.getByLabel(/^Eisenhower summary,/);
  await expect(snapshots).toHaveCount(2);
  await page.reload();
  await snapshots.first().click();
  await page.getByLabel("Task list for Eisenhower").click();
  const original = page.getByText("Welcome to Yatma", { exact: true }).locator("..");
  await expect(original.getByText("Delegate")).toBeVisible();
  await page.getByLabel("Close task list").click();
  await snapshots.first().click();
  await snapshots.last().click();
  await page.getByLabel("Task list for Eisenhower").click();
  await expect(original.getByText("Schedule")).toBeVisible();
});

test("dark matrix keeps the focus indicator and actions inside a narrow pane", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.goto("/chat");
  await page.getByLabel("Message Cogsworth").fill("/eisenhower");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await page.keyboard.press("Shift");
  const heading = page.getByRole("heading", { name: "Eisenhower" });
  await expect(heading).toBeFocused();
  await expect(heading).toHaveCSS("outline-style", "solid");
  await expect(page.getByLabel("Current activity")).toHaveCSS("outline-style", "none");
  await page.getByLabel("Next task").click();
  await page.getByLabel("Next task").click();
  const card = page.getByLabel("Drag Choose a task for Today and open focus mode to a quadrant");
  await expect(card).toBeInViewport();
  await expect(page.getByLabel("Cancel activity")).toBeInViewport();
  await page.screenshot({ path: info.outputPath("dark-long-title.png") });
  await page.getByLabel(/Place Choose a task .* in Neither urgent nor important/).click();
  await expect(page.getByText("Confirm changes")).toBeInViewport();
  await page.screenshot({ path: info.outputPath("dark-placed.png") });
});

test("each quadrant has a top-left heading and every placed task has its own titled mini card", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/chat");
  await page.getByLabel("Message Cogsworth").fill("/eisenhower");
  await page.getByLabel("Send", { exact: true }).click();
  const board = page.getByLabel("Current activity");
  const titles = [
    "Welcome to Yatma",
    "Pick a task for today",
    "Choose a task for Today and open focus mode",
  ];
  const mini = (title: string) =>
    board.getByRole("button", { name: "Select " + title + " in Do", exact: true });
  for (const [i, title] of titles.entries()) {
    await page.getByLabel("Place " + title + " in Urgent & important", { exact: true }).click();
    await expect(board.getByRole("button", { name: /^Select .* in Do$/ })).toHaveCount(i + 1);
    await expect(mini(title)).toBeVisible();
    if (i === 1) await page.screenshot({ path: info.outputPath("two-cards.png") });
  }
  for (const [width, height] of [
    [1280, 900],
    [390, 844],
  ] as const) {
    await page.setViewportSize({ width, height });
    const cells = [
      "Urgent & important",
      "Important, not urgent",
      "Urgent, not important",
      "Neither urgent nor important",
    ];
    const headings = ["Do", "Schedule", "Delegate", "Eliminate"];
    for (const [i, label] of cells.entries()) {
      const cell = board.getByLabel(label, { exact: true }).locator("..");
      await expect(async () => {
        const box = (await cell.boundingBox())!;
        const heading = (await cell.getByText(headings[i]!, { exact: true }).boundingBox())!;
        expect(heading.x - box.x).toBeLessThan(20);
        expect(heading.y - box.y).toBeLessThan(32);
      }).toPass({ timeout: 3000 });
    }
    const cell = (await board.getByLabel(cells[0]!, { exact: true }).locator("..").boundingBox())!;
    const boxes: (typeof cell)[] = [];
    for (const title of titles) {
      const tile = mini(title);
      const box = (await tile.boundingBox())!;
      expect(box.y + box.height).toBeLessThanOrEqual(cell.y + cell.height);
      expect(box.x + box.width).toBeLessThanOrEqual(cell.x + cell.width);
      for (const other of boxes)
        expect(box.x >= other.x + other.width || box.y >= other.y + other.height).toBeTruthy();
      boxes.push(box);
      await tile.hover();
      await expect(page.getByRole("tooltip")).toHaveText(title);
    }
    await page.screenshot({ path: info.outputPath("mini-cards-" + width + ".png") });
    await page.mouse.move(2, 2);
    await expect(page.getByRole("tooltip")).toHaveCount(0);
    await mini(titles[1]!).press("Shift+Tab");
    await expect(mini(titles[0]!)).toBeFocused();
    await expect(page.getByRole("tooltip")).toHaveText(titles[0]!);
  }
  await mini(titles[1]!).click();
  await page.getByLabel("Place Pick a task for today in Important, not urgent").click();
  await expect(mini(titles[1]!)).toHaveCount(0);
  await expect(board.getByLabel("Select Pick a task for today in Schedule")).toBeVisible();
  await page.getByLabel("Undo last change").click();
  await expect(mini(titles[1]!)).toBeVisible();
});
