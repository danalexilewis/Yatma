import { addAdminOpening } from "./task-rows";
import { expect, test, type Locator, type Page } from "@playwright/test";

async function swipe(page: Page, title: Locator, direction: "left" | "right") {
  await title.scrollIntoViewIfNeeded();
  const bounds = (await title.boundingBox())!;
  const y = Math.floor(bounds.y + bounds.height / 2);
  const x = Math.floor(bounds.x + bounds.width * (direction === "left" ? 0.78 : 0.18));
  const delta = direction === "left" ? -128 : 128;
  const input = await page.context().newCDPSession(page);
  await input.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  for (let step = 1; step <= 8; step++) {
    await input.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: x + (delta * step) / 8, y }],
    });
  }
  await input.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await input.detach();
}

test("desktop shortcuts follow hover and keyboard focus without moving rows", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 840 });
  await page.goto("/tasks");
  const title = page.getByLabel("Open task: Welcome to Yatma");
  const schedule = page.getByLabel("Schedule Welcome to Yatma for today");
  await expect(title).toBeVisible();
  await expect(schedule).toHaveCount(0);
  const before = await title.boundingBox();
  const code = page.getByLabel(/^Copy task link for Welcome to Yatma/);
  const right = (await code.boundingBox())!;
  await title.hover();
  await expect(schedule).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath("task-actions.png"),
    animations: "disabled",
  });
  expect(await title.boundingBox()).toEqual(before);
  expect(await code.boundingBox()).toEqual(right);
  const shortcut = await schedule.boundingBox();
  const nextWeek = (await page
    .getByLabel("Schedule Welcome to Yatma for next week")
    .boundingBox())!;
  expect(right.x - nextWeek.x - nextWeek.width).toBeGreaterThanOrEqual(0);
  expect(right.x - nextWeek.x - nextWeek.width).toBeLessThanOrEqual(12);
  await page.getByRole("heading", { name: "Tasks", exact: true }).hover();
  await expect(schedule).toHaveCount(0);
  await title.focus();
  await page.keyboard.press("Tab");
  await expect(schedule).toBeFocused();
  await expect(schedule).toHaveCSS("outline-offset", "1px");
  expect(await schedule.boundingBox()).toEqual(shortcut);
  expect(await code.boundingBox()).toEqual(right);
  await page.keyboard.press("Enter");
  await expect(title).toContainText("Scheduled");
  await page.goto("/today");
  await page.getByRole("button", { name: /^Review (plan|today's tasks)$/ }).click();
  const planned = page.getByRole("button", { name: "Welcome to Yatma", exact: true });
  await expect(planned).toBeVisible();
  const remove = page.getByLabel("Remove Welcome to Yatma from today");
  await expect(remove).toBeVisible();
  const position = await remove.boundingBox();
  const suggest = page.getByLabel("Move Welcome to Yatma to suggested", { exact: true });
  await expect(suggest).toHaveCount(0);
  await planned.hover();
  await expect(suggest).toBeVisible();
  expect(await remove.boundingBox()).toEqual(position);
  await page.goto("/today");
  await expect(page.getByLabel("Open Welcome to Yatma", { exact: true })).toHaveCount(0);
  const open = page.getByLabel("Remove Welcome to Yatma from today", { exact: true });
  await expect(open).toBeVisible();
  await expect(page.getByText("Your stack · 1")).toBeVisible();
  const original = (await open.boundingBox())!;
  const entry = page.getByLabel("Open details: Welcome to Yatma");
  const entryBounds = await entry.boundingBox();
  await entry.hover();
  const off = page.getByLabel(/^Tomorrow: Welcome to Yatma/);
  await expect(off).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath("stack-actions.png"),
    animations: "disabled",
  });
  expect(await open.boundingBox()).toEqual(original);
  expect(await entry.boundingBox()).toEqual(entryBounds);
  const lastAction = (await off.boundingBox())!;
  expect(lastAction.x + lastAction.width).toBeCloseTo(original.x, 0);
});

test.describe("touch rows", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test("opening playback keeps the title and trailing buttons in place", async ({ page }) => {
    await page.goto("/today");
    await addAdminOpening(page);
    const more = page.getByLabel("Playback actions for Mindfulness");
    const remove = page.getByLabel("Remove Mindfulness from today");
    const title = page.getByLabel("Open details: Mindfulness");
    await expect(more).toBeVisible();
    const positions = () => Promise.all([title, more, remove].map((item) => item.boundingBox()));
    const before = await positions();
    await more.tap();
    const start = page.getByLabel("Start Mindfulness", { exact: true });
    await expect(start).toBeVisible();
    expect(await positions()).toEqual(before);
    await more.tap();
    await expect(start).toHaveCount(0);
    expect(await positions()).toEqual(before);
  });

  test("swiping reveals task, Today and morning actions without performing them", async ({
    page,
  }) => {
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    await page.clock.setFixedTime(new Date(2026, 11, 14, 15));
    await page.goto("/tasks");
    const task = page.getByLabel("Open task: Welcome to Yatma");
    await expect(task).toBeVisible();
    await swipe(page, task, "right");
    const schedule = button("Schedule Welcome to Yatma for today");
    await expect(schedule).toBeVisible();
    await expect(task).not.toContainText("Scheduled");
    await schedule.tap();
    await expect(task).toContainText("Scheduled 2026-12-14");
    await swipe(page, page.getByLabel("Open task: Pick a task for today"), "left");
    await expect(button("Schedule Pick a task for today for tomorrow")).toBeVisible();
    await button("Schedule Pick a task for today for next week").tap();
    await expect(page.getByLabel("Open task: Pick a task for today")).toContainText(
      "Scheduled 2026-12-21",
    );

    await page.goto("/today");
    const entry = page.getByLabel("Open details: Welcome to Yatma");
    await expect(page.getByText("Your stack · 1")).toBeVisible();
    await expect(entry).toBeVisible();
    await swipe(page, entry, "right");
    await expect(button("Start Welcome to Yatma")).toBeVisible();
    await expect(button("Pause Welcome to Yatma")).toHaveCount(0);
    await button("Start Welcome to Yatma").tap();
    await expect(page.getByText(/Playing ·/)).toBeVisible();
    await expect(button("Start Welcome to Yatma")).toHaveCount(0);
    await expect(button("Close row actions")).toHaveCount(0);
    await swipe(page, entry, "right");
    await button("Pause Welcome to Yatma").tap();
    await expect(page.getByText(/Playing ·/)).toHaveCount(0);
    await expect(button("Close row actions")).toHaveCount(0);
    await swipe(page, entry, "left");
    await expect(button("Tomorrow: Welcome to Yatma")).toBeVisible();
    await expect(button("Later: Welcome to Yatma")).toBeVisible();
    await expect(entry).toBeAttached();

    await page.clock.setFixedTime(new Date(2026, 11, 15, 9));
    await page.goto("/today");
    await button("Review today's tasks").tap();
    const carried = button("Review Welcome to Yatma");
    await swipe(page, carried, "left");
    await expect(button("Next week · Welcome to Yatma")).toBeVisible();
    await expect(button("Tomorrow · Welcome to Yatma")).toBeVisible();
    await expect(button("Done · Welcome to Yatma")).toHaveCount(0);
    // The tiles are stationary underneath the row, so wait for the row to clear both labels.
    const tomorrow = (await button("Tomorrow · Welcome to Yatma").boundingBox())!;
    await expect
      .poll(async () => {
        const foreground = (await button("Close row actions").boundingBox())!;
        return foreground.x + foreground.width;
      })
      .toBeLessThanOrEqual(tomorrow.x + 1);
    await page.screenshot({ path: test.info().outputPath("defer.png"), animations: "disabled" });
    await button("Close row actions").tap();
    await expect(button("Next week · Welcome to Yatma")).toHaveCount(0);
    await swipe(page, carried, "right");
    await expect(button("Cancel · Welcome to Yatma")).toBeVisible();
    await button("Done · Welcome to Yatma").tap();
    await expect(page.getByLabel("Actual minutes for Welcome to Yatma")).toHaveValue("");
    await button("Keep open").tap();
    await expect(carried).toBeVisible();
    await button("Actions for Welcome to Yatma").tap();
    await button("Tomorrow · Welcome to Yatma").tap();
    await expect(carried).toHaveCount(0);
  });
});

test("phone task cards give the title and description room", async ({ page }, info) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/tasks");
  const title = page.getByLabel("Open task: Welcome to Yatma");
  const code = page.getByLabel(/^Copy task link for Welcome to Yatma/);
  await expect(title).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await expect
    .poll(async () => (await code.boundingBox())!.y - (await title.boundingBox())!.y)
    .toBeGreaterThan(30);
  await page.screenshot({ path: info.outputPath("tasks.png"), animations: "disabled" });
  await title.click();
  const field = page.getByLabel("Task description");
  await expect(field).toBeInViewport();
  await expect(field).toHaveCSS("width", "280px");
  await page.screenshot({ path: info.outputPath("detail.png"), animations: "disabled" });
  await page.addStyleTag({ content: "textarea { font-size: 20px !important; }" });
  await field.fill("Review delivery details and confirm the destination. ".repeat(5));
  await expect.poll(async () => field.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
});
