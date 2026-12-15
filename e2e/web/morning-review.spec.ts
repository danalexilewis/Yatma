import { expect, test } from "@playwright/test";
import { scheduleToday } from "./task-rows";

test("Morning review previews a review change and remembers completion after reload", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date(2026, 11, 15, 10));
  await page.setViewportSize({ width: 1280, height: 880 });
  await page.goto("/tasks");
  await page.getByRole("button", { name: "Add task", exact: true }).click();
  await page.getByLabel("New task title").fill("Supplier quote");
  await page.getByLabel("Create task", { exact: true }).click();
  await scheduleToday(page, "Supplier quote");
  await page.getByRole("link", { name: "Home" }).first().click();
  await expect(page).toHaveURL(/\/today$/);
  await expect(page.getByRole("button", { name: "Review today's tasks" })).toBeVisible();
  await page.getByRole("button", { name: "Review today's tasks" }).click();
  await page.getByLabel("Review transcript").fill("Leave supplier quote for later.");
  await page.getByRole("button", { name: "Preview changes" }).click();
  await expect(page.getByText("Remove Supplier quote from today", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Supplier quote", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Apply changes" }).click();
  await expect(page.getByText("No tasks planned for today.")).toBeVisible();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByRole("button", { name: "Supplier quote", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Finish review" }).click();
  await expect(page.getByText("Review complete.")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Review plan" })).toBeVisible();
  await expect(page.getByLabel("Open details: Supplier quote")).toBeVisible();
});

for (const [width, colorScheme] of [
  [390, "dark"],
  [744, "light"],
] as const) {
  test(`Review prompts at the cutoff at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.clock.setFixedTime(new Date(2026, 11, 15, 7, 59));
    await page.goto("/today");
    await expect(page.getByRole("button", { name: "Review plan" })).toBeVisible();
    await page.clock.setFixedTime(new Date(2026, 11, 15, 8));
    await expect(page.getByRole("button", { name: "Review today's tasks" })).toBeVisible();
    await page.getByRole("button", { name: "Review today's tasks" }).click();
    const mic = page.getByRole("button", { name: "Record review" });
    await expect(mic).toHaveCount(0);
    const bounds = (await page.getByLabel("Review transcript").boundingBox())!;
    expect(bounds.width).toBeGreaterThanOrEqual(44);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
    await expect(page.getByLabel("Review transcript")).toBeVisible();
    await page.screenshot({
      path: test.info().outputPath("empty-review.png"),
      animations: "disabled",
    });
  });
}

test("a morning review resolves yesterday and fills today from saved priorities", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.clock.setFixedTime(new Date(2026, 11, 14, 16));
  const button = (name: string) => page.getByRole("button", { name, exact: true });

  await test.step("Plan Monday, rank the backlog and capture a late request", async () => {
    await page.goto("/tasks");
    await button("Add task").click();
    const monday = ["Send invoices", "Call printer", "File receipts", "Book old venue"];
    for (const title of [...monday, "Draft proposal", "Review designs"]) {
      await page.getByLabel("New task title").fill(title);
      await page.getByLabel("Create task", { exact: true }).click();
      await expect(page.getByLabel("Open task: " + title)).toBeVisible();
    }
    await page.getByLabel("Cancel new task").click();
    await page.getByLabel("Open task: Send invoices").click();
    const estimate = page.getByLabel("Original task estimate in minutes");
    await estimate.fill("20");
    await estimate.blur();
    await page.keyboard.press("Escape");
    for (const title of monday) {
      await scheduleToday(page, title);
    }

    await page.goto("/chat");
    await page.getByLabel("Message Cogsworth").fill("/rank");
    await page.getByLabel("Send", { exact: true }).click();
    await page.getByLabel("Move Review designs up").click();
    await button("Confirm changes").click();
    await expect(page.getByLabel("Rank summary,")).toBeVisible();
    await page
      .getByRole("navigation", { name: "Workspace navigation" })
      .getByRole("button", { name: "Create a task" })
      .click();
    await page.getByPlaceholder("Type a change…").fill("Reply to customer");
    await page.getByLabel("Save capture as a task").click();
    await expect(page.getByLabel("Review 1 item")).toBeVisible();
  });

  await test.step("Start Tuesday with suggestions and set aside two hours for tasks", async () => {
    await page.clock.setFixedTime(new Date(2026, 11, 15, 8, 15));
    await page.goto("/today");
    await expect(page.getByRole("button", { name: "Review today's tasks" })).toBeVisible();
    await button("Review today's tasks").click();
    await expect(page.getByRole("heading", { name: "Inbox" })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Suggested for today" })).toHaveCount(1);
    await button("Edit available minutes").click();
    await page.getByLabel("available minutes", { exact: true }).fill("120");
    await button("Save available minutes").click();
    await expect(page.getByText("0 min planned · 120 min left")).toBeVisible();
    await expect(button("Review Reply to customer")).toContainText("Captured task");
    await button("Add Reply to customer to today").click();
    await button("Add to end").click();
    await expect(button("Review Reply to customer")).toHaveCount(0);
    await expect(page.getByText("30 min planned · 90 min left")).toBeVisible();
  });

  await test.step("Report actual time, defer two items and cancel one", async () => {
    await expect(page.getByLabel("Close review", { exact: true })).toHaveCount(0);
    await page.getByRole("heading", { name: "Suggested for today" }).hover();
    await expect(button("Done · Send invoices")).toHaveCount(0);
    const estimate = page.getByLabel("Estimate minutes for Send invoices");
    const fixedEstimate = (await estimate.boundingBox())!;
    const fixedApproval = await button("Add Send invoices to today").boundingBox();
    await button("Review Send invoices").hover();
    await expect(button("Done · Send invoices")).toBeVisible();
    expect(await estimate.boundingBox()).toEqual(fixedEstimate);
    expect(await button("Add Send invoices to today").boundingBox()).toEqual(fixedApproval);
    const nextWeek = (await button("Next week · Send invoices").boundingBox())!;
    expect(fixedEstimate.x - nextWeek.x - nextWeek.width).toBeGreaterThanOrEqual(0);
    expect(fixedEstimate.x - nextWeek.x - nextWeek.width).toBeLessThanOrEqual(12);
    await expect(button("Tomorrow · Call printer")).toHaveCount(0);
    await page.screenshot({ path: test.info().outputPath("suggestions.png") });
    await button("Done · Send invoices").click();
    await expect(page.getByText("Estimated 20 min", { exact: true })).toBeVisible();
    const actual = page.getByLabel("Actual minutes for Send invoices");
    await expect(actual).toHaveValue("");
    await expect(button("Save and complete")).toBeDisabled();
    await actual.fill("0");
    await expect(button("Save and complete")).toBeDisabled();
    await actual.fill("25");
    await button("Save and complete").click();
    await expect(button("Review Send invoices")).toHaveCount(0);
    await expect(page.getByText(/Logging time is optional/)).toBeVisible();
    await button("Review Call printer").hover();
    await button("Tomorrow · Call printer").click();
    await expect(button("Review Call printer")).toHaveCount(0);
    await button("Review File receipts").hover();
    await button("Next week · File receipts").click();
    await expect(button("Review File receipts")).toHaveCount(0);
    await button("Review Book old venue").hover();
    await button("Cancel · Book old venue").click();
    await button("Confirm cancellation").click();
    await expect(page.getByText(/Planned yesterday/)).toHaveCount(0);
    await button("Undo").click();
    await button("Review Book old venue").hover();
    await button("Cancel · Book old venue").click();
    await button("Confirm cancellation").click();
    await expect(page.getByText(/Planned yesterday/)).toHaveCount(0);
  });

  await test.step("Approve two ranked tasks, then check the committed plan after reload", async () => {
    await expect(button("Review designs")).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: /^Add (Review designs|Draft proposal) to today$/ }),
    ).toHaveCount(2);
    await expect(
      page.getByRole("button", { name: /^Add (Review designs|Draft proposal) to today$/ }).first(),
    ).toHaveAccessibleName("Add Review designs to today");
    await page.getByLabel("Estimate minutes for Review designs").fill("40");
    await button("Add Review designs to today").click();
    await button("Add to end").click();
    await expect(page.getByText("70 min planned · 50 min left")).toBeVisible();
    await page.getByLabel("Estimate minutes for Draft proposal").fill("60");
    await expect(page.getByText("Adding this would put you 10 min over.")).toBeVisible();
    await button("Add Draft proposal to today").click();
    await button("Add to end").click();
    await expect(page.getByText("130 min planned · 10 min over")).toBeVisible();
    await button("Edit planned minutes for Draft proposal").click();
    await page.getByLabel("planned minutes for Draft proposal", { exact: true }).fill("50");
    await button("Save planned minutes for Draft proposal").click();
    await expect(page.getByText("120 min planned · Task budget full")).toBeVisible();
    await button("Finish review").click();
    await expect(page.getByText("Review complete.")).toBeVisible();
    await page.reload();
    for (const title of ["Reply to customer", "Review designs", "Draft proposal"]) {
      await expect(page.getByLabel("Open details: " + title)).toHaveCount(1);
    }
    await button("Review plan").click();
    await expect(page.getByText("120 min planned · Task budget full")).toBeVisible();
    await expect(page.getByText(/planned 20 min and reported 25 min/)).toBeVisible();
    await page.screenshot({ path: test.info().outputPath("budget.png"), animations: "disabled" });
    await expect(page.getByLabel("Add Review designs to today")).toHaveCount(0);
    await expect(page.getByText(/Planned yesterday/)).toHaveCount(0);
    await page.goto("/chat");
    await expect(page.getByLabel("Review inbox")).toBeVisible();
    await page.goto("/tasks");
    await expect(page.getByLabel("Open task: Call printer")).toContainText("Scheduled 2026-12-16");
    await expect(page.getByLabel("Open task: File receipts")).toContainText("Scheduled 2026-12-21");
    await button("Open tasks").click();
    await page.getByText("Completed", { exact: true }).click();
    await expect(page.getByLabel("Open task: Send invoices")).toContainText(
      "25 min reported · 20 min estimated",
    );
    await button("Completed").click();
    await page.getByText("Cancelled", { exact: true }).click();
    await expect(page.getByLabel("Reopen Book old venue")).toBeVisible();
    await page.screenshot({
      path: test.info().outputPath("cancelled.png"),
      animations: "disabled",
    });
  });
});

test("a timed task accepts a separate optional report on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.setFixedTime(new Date(2026, 11, 15, 9));
  await page.goto("/tasks");
  await scheduleToday(page, "Welcome to Yatma");
  await page.goto("/today");
  await page.getByRole("button", { name: "Review today's tasks" }).click();
  await page.getByLabel("Edit planned minutes for Welcome to Yatma").click();
  await page.getByLabel("planned minutes for Welcome to Yatma", { exact: true }).fill("15");
  await page.getByLabel("Save planned minutes for Welcome to Yatma").click();
  await expect(page.getByText("15 min planned · 465 min left")).toBeVisible();
  await page.goto("/today");
  await page.getByLabel("Playback actions for Welcome to Yatma").click();
  await page.getByLabel("Start Welcome to Yatma", { exact: true }).click();
  await expect(page.getByLabel("Pause Welcome to Yatma")).toBeVisible();
  await page.clock.setFixedTime(new Date(2026, 11, 15, 9, 12));
  await page.getByLabel("Finish Welcome to Yatma", { exact: true }).click();
  await expect(page.getByText(/Estimated 15 min · Tracked 12:00/)).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("report.png") });
  const actual = page.getByLabel("Actual minutes for Welcome to Yatma");
  await expect(actual).toHaveValue("");
  await page.getByRole("button", { name: "Keep open" }).click();
  await expect(page.getByLabel("Pause Welcome to Yatma")).toBeVisible();
  await page.getByLabel("Finish Welcome to Yatma", { exact: true }).click();
  await actual.fill("18");
  await page.getByRole("button", { name: "Save and complete" }).click();
  await expect(page.getByLabel("Open details: Welcome to Yatma")).toHaveCount(0);
  await page.goto("/today");
  await page.getByRole("button", { name: "Review today's tasks" }).click();
  await expect(page.getByText(/planned 15 min and reported 18 min/)).toBeVisible();
});

test("waiting for a reply leaves today free and suggests one follow-up after a week", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.setFixedTime(new Date(2026, 11, 14, 15));
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const title = "Book a meeting with Serge";
  await page.goto("/tasks");
  await button("Add task").click();
  await page.getByLabel("New task title").fill(title);
  await page.getByLabel("Create task", { exact: true }).click();
  await page.getByLabel("Cancel new task").click();
  await scheduleToday(page, title);
  await page.getByLabel("Open task: " + title).click();
  await button("Set a follow-up").click();
  await page.screenshot({ path: test.info().outputPath("waiting.png"), animations: "disabled" });
  await page.getByRole("radio", { name: "Follow up in 1 week" }).click();
  await expect(page.getByText(/Waiting for reply · Follow up 2026-12-21/).last()).toBeVisible();

  await page.clock.setFixedTime(new Date(2026, 11, 20, 9));
  await page.goto("/today");
  await button("Review today's tasks").click();
  await expect(page.getByText("No tasks planned for today.")).toBeVisible();
  await expect(button("Review " + title)).toHaveCount(0);

  await page.clock.setFixedTime(new Date(2026, 11, 21, 9));
  await page.reload();
  await expect(button("Review " + title)).toContainText("Follow up · Due 2026-12-21");
  await expect(button(title)).toHaveCount(0);
  await button("Review today's tasks").click();
  await expect(button("Review " + title)).toHaveCount(1);
  await button("Add " + title + " to today").click();
  await button("Add to end").click();
  await expect(button(title)).toHaveCount(1);
  await expect(button("Review " + title)).toHaveCount(0);
  await button("Undo").click();
  await button("Review " + title).click();
  await button("Manage follow-up").click();
  await page.getByRole("radio", { name: "Follow up in 2 weeks" }).click();
  await expect(page.getByText(/Waiting for reply · Follow up 2027-01-04/).last()).toBeVisible();
  await button("Manage follow-up").click();
  await page.getByRole("radio", { name: "Reply received" }).click();
  await expect(page.getByRole("radio", { name: "Reply received" })).toHaveCount(0);
  const details = page.getByRole("dialog", { name: "Task details" });
  await expect(details.getByText("Reply received", { exact: true })).toBeVisible();
  await details.getByLabel("Close task details").click();
  await expect(page).toHaveURL(/\/today$/);
  await expect(button("Review " + title)).toContainText("Reply received");
  await page.reload();
  await expect(button("Review " + title)).toContainText("Reply received");
  await button("Add " + title + " to today").click();
  await button("Add to end").click();
  await expect(page.getByLabel("Open details: " + title)).toHaveCount(1);
  await page.clock.setFixedTime(new Date(2027, 0, 4, 9));
  await page.reload();
  await button("Review today's tasks").click();
  await expect(button("Review " + title)).toHaveCount(0);
});
