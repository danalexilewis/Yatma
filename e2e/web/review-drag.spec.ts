import { expect, test, type Page } from "@playwright/test";
import { storyboard } from "./storyboard";
import { scheduleToday } from "./task-rows";

const welcome = "Welcome to Yatma";
const plan = "Pick a task for today";

function button(page: Page, name: string) {
  return page.getByRole("button", { name, exact: true });
}

function grip(page: Page, title: string) {
  return button(page, "Move " + title);
}

async function start(page: Page, ...tasks: string[]) {
  await page.clock.setFixedTime(new Date(2026, 11, 14, 9));
  await page.goto("/tasks");
  for (const title of tasks) await scheduleToday(page, title);
  await page.goto("/today");
  await button(page, "Review today's tasks").click();
}

async function expectFirst(page: Page, title: string) {
  await expect(
    page
      .getByRole("button", { name: /^Move (Welcome to Yatma|Pick a task for today)$/ })
      .first(),
  ).toHaveAccessibleName("Move " + title);
}

async function dragToEdge(page: Page, title: string, side: "left" | "right") {
  const bounds = (await grip(page, title).boundingBox())!;
  const y = bounds.y + bounds.height / 2;
  await page.mouse.move(bounds.x + bounds.width / 2, y);
  await page.mouse.down();
  await page.mouse.move(side === "right" ? page.viewportSize()!.width - 20 : 260, y, { steps: 8 });
  await expect(page.getByText("Later", { exact: true })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("later-edge.png"), animations: "disabled" });
}

test("reorders both lists and moves tasks across the plan with their estimates", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 980 });
  await start(page, welcome, plan);
  await expectFirst(page, welcome);
  await grip(page, welcome).dragTo(grip(page, plan), { targetPosition: { x: 18, y: 43 } });
  await expectFirst(page, plan);
  await grip(page, welcome).dragTo(page.getByText("No suggestions right now."));
  await expect(button(page, "Review " + welcome)).toBeVisible();
  await page.getByLabel("Estimate minutes for " + welcome).fill("15");
  await grip(page, welcome).dragTo(grip(page, plan), { targetPosition: { x: 18, y: 3 } });
  await expectFirst(page, welcome);
  await expect(page.getByLabel("Edit planned minutes for " + welcome)).toContainText("15 min");
  await button(page, "Undo").click();
  await expect(button(page, "Review " + welcome)).toBeVisible();
  await grip(page, plan).dragTo(grip(page, welcome), { targetPosition: { x: 18, y: 3 } });
  await expect(page.getByText("No tasks planned for today.")).toBeVisible();
  await expect(page.getByText("Drag a task here or tap its plus button.")).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("empty-today.png"), animations: "disabled" });
  await expectFirst(page, plan);
  await grip(page, plan).dragTo(grip(page, welcome), { targetPosition: { x: 18, y: 43 } });
  await expectFirst(page, welcome);
  await page.reload();
  await button(page, "Review today's tasks").click();
  await expectFirst(page, welcome);
  const source = (await grip(page, plan).boundingBox())!;
  const today = (await page.getByText("No tasks planned for today.").boundingBox())!;
  await page.mouse.move(source.x + 24, source.y + 24);
  await page.mouse.down();
  await page.mouse.move(source.x + 24, today.y + 10, { steps: 6 });
  await expect(page.getByText("Release to add this task.")).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("dropping.png"), animations: "disabled" });
  await page.mouse.up();
  await expect(button(page, plan)).toBeVisible();
  await expect(button(page, "Review " + welcome)).toBeVisible();
  await page.goto("/today");
  await expect(page.getByLabel("Open details: " + plan)).toBeVisible();
  await expect(page.getByLabel("Open details: " + welcome)).toHaveCount(0);
});

test("the time and actions stay aligned on hover and on compact cards", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 920 });
  await start(page, welcome, plan);
  await grip(page, plan).dragTo(page.getByText("No suggestions right now."));
  const title = button(page, "Review " + plan);
  const estimate = page.getByLabel("Estimate minutes for " + plan);
  const add = button(page, "Add " + plan + " to today");
  await expect(title).toBeVisible();
  const field = await estimate.boundingBox();
  const approval = await add.boundingBox();
  const remove = button(page, "Remove " + welcome + " from today");
  expect((await remove.boundingBox())!.x).toBeCloseTo(approval!.x, 0);
  await title.hover();
  await expect(button(page, "Next week · " + plan)).toBeVisible();
  expect(await estimate.boundingBox()).toEqual(field);
  expect(await add.boundingBox()).toEqual(approval);
  await page.setViewportSize({ width: 320, height: 930 });
  const more = button(page, "Actions for " + plan);
  await expect(more).toBeVisible();
  const handle = (await grip(page, plan).boundingBox())!;
  const text = (await title.boundingBox())!;
  const minutes = (await estimate.boundingBox())!;
  const submit = (await add.boundingBox())!;
  expect(Math.abs(minutes.x - text.x)).toBeLessThanOrEqual(2);
  const menu = (await more.boundingBox())!;
  expect(Math.abs(minutes.y + minutes.height / 2 - menu.y - menu.height / 2)).toBeLessThan(2);
  expect(submit.y).toBeCloseTo(handle.y, 0);
  await page.screenshot({ path: test.info().outputPath("phone-plan.png"), animations: "disabled" });
  expect((await remove.boundingBox())!.x).toBeCloseTo(submit.x, 0);
  expect(minutes.y).toBeGreaterThanOrEqual(text.y + text.height);
  const time = (await button(page, "Edit planned minutes for " + welcome).boundingBox())!;
  const planned = (await grip(page, welcome).boundingBox())!;
  expect(time.x).toBeCloseTo(text.x, 0);
  expect((await remove.boundingBox())!.y).toBeCloseTo(planned.y, 0);
  await grip(page, welcome).dragTo(grip(page, plan));
  await expect(button(page, "Review " + welcome)).toBeVisible();
  await expectFirst(page, welcome);
  await grip(page, welcome).dragTo(grip(page, plan));
  await expectFirst(page, plan);
});

test("holding the grip near the bottom scrolls to an offscreen drop location", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 410 });
  await start(page, welcome, plan);
  const handle = grip(page, welcome);
  await handle.scrollIntoViewIfNeeded();
  await expect(handle).toBeInViewport();
  await expect(page.getByText("No suggestions right now.")).not.toBeInViewport();
  const bounds = (await handle.boundingBox())!;
  const x = bounds.x + bounds.width / 2;
  await page.mouse.move(x, bounds.y + bounds.height / 2);
  await page.mouse.down();
  await page.mouse.move(x, 397, { steps: 5 });
  await expect.poll(async () => (await handle.boundingBox())!.y).toBeLessThan(145);
  await page.mouse.move(x, 210);
  const destination = (await page.getByText("Drop here to move off today").boundingBox())!;
  await page.mouse.move(x, destination.y + 12);
  await page.mouse.up();
  await expect(button(page, "Review " + welcome)).toBeVisible();
  await expect(button(page, plan)).toBeVisible();
});

test("edge drops are cancellable and the preferred side survives a reload", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await start(page, welcome);
  const heading = page.getByRole("heading", { name: "Choose a future date" });
  await dragToEdge(page, welcome, "right");
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(heading).toHaveCount(0);
  await dragToEdge(page, welcome, "right");
  await page.mouse.up();
  await expect(heading).toBeVisible();
  await button(page, "Cancel").click();
  await expect(button(page, welcome)).toBeVisible();
  await page.goto("/settings");
  await page.getByRole("tab", { name: "Morning review" }).click();
  await page.getByLabel("Future drop side").click();
  await expect(page.getByRole("radio", { name: "Left" })).toBeInViewport();
  await page.screenshot({ path: test.info().outputPath("drop-setting.png"), animations: "disabled" });
  await page.getByRole("radio", { name: "Left" }).click();
  await button(page, "Save morning review settings").click();
  await expect(page.getByText("Morning review settings saved.")).toBeVisible();
  await page.goto("/today");
  await button(page, "Review today's tasks").click();
  await dragToEdge(page, welcome, "right");
  await page.mouse.up();
  await expect(heading).toHaveCount(0);
  await dragToEdge(page, welcome, "left");
  await page.mouse.up();
  await expect(heading).toBeVisible();
  await button(page, "Next week").click();
  await expect(page.getByText("No tasks planned for today.")).toBeVisible();
  await page.goto("/tasks");
  await expect(page.getByLabel("Open task: " + welcome)).toContainText("Scheduled 2026-12-21");
});

test("Morning review accepts a drop into an empty Suggested section and a keyboard move to a custom date", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await start(page, welcome);
  await button(page, "Finish review").click();
  await expect(page.getByText("Review complete.")).toBeVisible();
  await expect(page.getByText("Suggested for today")).toHaveCount(0);
  await button(page, "Review plan").click();
  const bounds = (await grip(page, welcome).boundingBox())!;
  const x = bounds.x + bounds.width / 2;
  await page.mouse.move(x, bounds.y + bounds.height / 2);
  await page.mouse.down();
  await page.mouse.move(x, bounds.y + bounds.height, { steps: 3 });
  const drop = (await page.getByText("Drop here to move off today").boundingBox())!;
  await page.mouse.move(x, drop.y + 12);
  await page.mouse.up();
  await expect(button(page, "Review " + welcome)).toBeVisible();
  await page.reload();
  await grip(page, welcome).press("Enter");
  const date = page.getByLabel("Future date", { exact: true });
  await date.fill("2026-12-14");
  await button(page, "Save future date").click();
  await expect(page.getByText("Choose a date after today.")).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("date-check.png"), animations: "disabled" });
  await date.fill("2027-01-06");
  await button(page, "Save future date").click();
  await expect(page.getByText(welcome + " moved to 2027-01-06.")).toBeVisible();
  await page.goto("/tasks");
  await expect(page.getByLabel("Open task: " + welcome)).toContainText("Scheduled 2027-01-06");
});

test.describe("touch drag", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test("dragging the grip moves a task without opening the row or swiping it", async ({ page }) => {
    await start(page, welcome);
    const bounds = (await grip(page, welcome).boundingBox())!;
    const target = (await page.getByText("No suggestions right now.").boundingBox())!;
    const input = await page.context().newCDPSession(page);
    const x = bounds.x + bounds.width / 2;
    const y = bounds.y + bounds.height / 2;
    await input.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    for (let i = 1; i <= 8; i++) {
      await input.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x, y: y + ((target.y + 10 - y) * i) / 8 }],
      });
    }
    await expect(page.getByText("Later", { exact: true })).toBeVisible();
    await input.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await input.detach();
    await expect(button(page, "Review " + welcome)).toBeVisible();
    await expect(button(page, "Close row actions")).toHaveCount(0);
    await page.setViewportSize({ width: 320, height: 750 });
    const approval = button(page, "Add " + welcome + " to today");
    await expect(approval).toBeVisible();
    const approve = (await approval.boundingBox())!;
    expect(approve.x + approve.width).toBeLessThanOrEqual(320);
    await grip(page, welcome).tap();
    await button(page, "Add to today").tap();
    await expect(button(page, welcome)).toBeVisible();
  });
});

test("plus offers a queue position or a running timer, without scheduling on open", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 950 });
  await start(page, welcome, plan);
  await grip(page, plan).dragTo(page.getByText("No suggestions right now."));
  const add = button(page, "Add " + plan + " to today");
  await add.click();
  await expect(button(page, "Start now")).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("add-menu.png"), animations: "disabled" });
  await button(page, "Cancel").click();
  await expect(button(page, "Review " + plan)).toBeVisible();
  await add.click();
  await button(page, "Set next").click();
  await expectFirst(page, plan);
  await button(page, "Undo").click();
  await expect(button(page, "Review " + plan)).toBeVisible();
  await add.click();
  await button(page, "Add to end").click();
  await expect(button(page, plan)).toBeVisible();
  await expectFirst(page, welcome);
  await button(page, "Undo").click();
  await expect(button(page, "Review " + plan)).toBeVisible();
  await page.getByLabel("Estimate minutes for " + plan).fill("20");
  await add.click();
  await button(page, "Start now").click();
  await expectFirst(page, plan);
  await expect(page.getByText("50 min planned · 430 min left")).toBeVisible();
  await expect(page.getByText(/Timer running · Pause in Today/)).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("playing.png"), animations: "disabled" });
  await page.goto("/today");
  await expect(page.getByText(/Playing ·/)).toBeVisible();
  await page.getByLabel("Open details: " + plan).hover();
  await expect(button(page, "Pause " + plan)).toBeVisible();
});

test("minus defers to the first of next month or cancels with a reason saved to task history", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await start(page, welcome, plan);
  const remove = button(page, "Remove " + welcome + " from today");
  await remove.click();
  await expect(button(page, "Tomorrow")).toBeVisible();
  await expect(button(page, "Next week")).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("remove-menu.png"), animations: "disabled" });
  await button(page, "Next month").click();
  await expect(page.getByText(welcome + " moved to 2027-01-01.")).toBeVisible();
  await button(page, "Remove " + plan + " from today").click();
  await button(page, "Cancel task").click();
  await page.getByLabel("Cancellation reason").fill("Discard this draft");
  await button(page, "Keep task").click();
  await expect(button(page, plan)).toBeVisible();
  await button(page, "Remove " + plan + " from today").click();
  await button(page, "Cancel task").click();
  const reason = page.getByLabel("Cancellation reason");
  await expect(reason).toHaveValue("");
  await reason.fill("We agreed on a new plan");
  await page.screenshot({ path: test.info().outputPath("cancel-reason.png"), animations: "disabled" });
  await button(page, "Confirm cancellation").click();
  await expect(page.getByText("No tasks planned for today.")).toBeVisible();
  await page.reload();
  await button(page, "Undo").click();
  await page.getByLabel("Open details: " + plan).click();
  await expect(page.getByText(/We agreed on a new plan/)).toBeVisible();
  await expect(page.getByText(/Discard this draft/)).toHaveCount(0);
  await page.goto("/tasks");
  await expect(page.getByLabel("Open task: " + welcome)).toContainText("Scheduled 2027-01-01");
});

test(
  "Home exposes both planning dialogs on the full day without starting review",
  { tag: "@storyboard" },
  async ({ page }) => {
    // Keep time moving so the focused panel can finish its entrance before each capture.
    await page.clock.install({ time: new Date(2026, 11, 14, 9) });
    await page.goto("/tasks");
    await scheduleToday(page, plan);
    await page.clock.setSystemTime(new Date(2026, 11, 15, 9));
    await page.goto("/tasks");
    await scheduleToday(page, welcome);
    await page.goto("/");
    await expect(page).toHaveURL(/\/today$/);
    await expect(page.getByLabel("Open details: " + welcome)).toBeVisible();
    const rest = page.getByLabel("Open details: Break").first();
    const remove = button(page, "Remove " + plan + " from today");
    const addDialog = page.getByRole("dialog", { name: "Add to today" });
    const removeDialog = page.getByRole("dialog", { name: "Remove from today" });
    await storyboard(page, "Plan a day with breaks", async (click) => {
      await click(button(page, "More options"), "Open stack options", "Break and template actions appear", button(page, "Insert break"));
      await click(button(page, "Insert break"), "Insert a break", "A break joins the plan", rest);
      await click(
        button(page, "Add " + plan + " to today"),
        "Click + on a suggestion",
        "Choose when to start",
        addDialog,
        async () => {
          await expect(addDialog).toHaveCSS("opacity", "1");
          await expect(addDialog.locator(":focus")).toHaveCount(1);
          await expect(button(page, "Start now")).toBeVisible();
        },
      );
      await click(
        button(page, "Add to end"),
        "Add to the end",
        "The task joins Today",
        page.getByLabel("Open details: " + plan),
      );
      await click(
        remove,
        "Click − on the task",
        "Defer or cancel the task",
        removeDialog,
        async () => {
          await expect(removeDialog).toHaveCSS("opacity", "1");
          await expect(removeDialog.locator(":focus")).toHaveCount(1);
          await expect(button(page, "Cancel task")).toBeVisible();
        },
      );
      await click(
        button(page, "Tomorrow"),
        "Choose tomorrow",
        "The task moves to Dec 16",
        page.getByText(plan + " moved to 2026-12-16.", { exact: true }),
        async () => {
          await expect(page.getByLabel("Open details: " + plan)).toHaveCount(0);
          await expect(rest).toBeVisible();
        },
      );
      await click(
        button(page, "Review today's tasks"),
        "Start the review",
        "Edit the budget in Today",
        page.getByText("Time available for tasks"),
      );
    });
    await expect(page).toHaveURL(/\/today$/);
    await expect(rest).toBeVisible();
    await expect(button(page, "Remove " + welcome + " from today")).toHaveCount(1);
  },
);
