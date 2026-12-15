import { addAdminOpening } from "./task-rows";
import { expect, test } from "@playwright/test";
import { storyboard } from "./storyboard";

test("mobile navigation gives all four tabs equal space and keeps More routes reachable", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page).toHaveURL(/\/today$/);
  const bar = page.getByRole("tablist");
  const tabs = bar.getByRole("tab");
  await expect(tabs).toHaveCount(4);
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 390, 430, 744]) {
    await page.setViewportSize({ width, height: 844 });
    const labels = ["Today", "Cogsworth", "Tasks", "More"];
    await expect(tabs.nth(1)).toContainText(labels[1]!);
    await expect(bar).toHaveCSS("width", `${width}px`);
    for (const [index, label] of labels.entries()) {
      const tab = tabs.nth(index);
      const target = (await tab.boundingBox())!;
      expect(target.x).toBeCloseTo((index * width) / 4, 0);
      expect(target.width).toBeCloseTo(width / 4, 0);
      expect(target.height).toBeGreaterThanOrEqual(48);
      const caption = tab.getByText(label, { exact: true });
      const bounds = (await caption.boundingBox())!;
      expect(bounds.y + bounds.height).toBeLessThanOrEqual(target.y + target.height - 2);
      expect(await caption.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
    }
    await bar.screenshot({ path: test.info().outputPath(`tabs-${width}.png`) });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await bar.getByRole("tab", { name: "Cogsworth" }).click();
  await expect(page.getByLabel("Message Cogsworth")).toBeVisible();
  for (const name of ["Projects", "Routines", "Settings"]) {
    await bar.getByRole("tab", { name: "More" }).click();
    await page.getByRole("link", { name, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/${name.toLowerCase()}$`));
    await expect(tabs).toHaveCount(4);
  }
});

test("resizing preserves drafts and adapts workspace navigation", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto("/chat");
  const draft = page.getByLabel("Message Cogsworth");
  const trigger = page.getByRole("button", { name: "Open workspace navigation" });
  const panel = page.getByRole("navigation", { name: "Workspace navigation" });
  const tabs = page.getByRole("tablist");
  await expect(tabs).toBeVisible();
  await draft.fill("Plan the garden");
  await page.setViewportSize({ width: 834, height: 1194 });
  await expect(tabs).toBeHidden();
  await trigger.click();
  await expect(panel).toHaveCSS("height", "1194px");
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await trigger.click();
  await panel.getByRole("link", { name: "Cogsworth", exact: true }).click();
  await expect(panel).toBeHidden();
  await expect(draft).toHaveValue("Plan the garden");
  await page.setViewportSize({ width: 1024, height: 1366 });
  await expect(trigger).toBeHidden();
  await expect(panel).toBeVisible();
  await page.getByLabel("Collapse desktop menu").click();
  await expect(panel).toHaveCSS("width", "76px");
  await page.setViewportSize({ width: 1080, height: 1920 });
  await expect(panel).toBeHidden();
  await expect(draft).toHaveValue("Plan the garden");
  await trigger.click();
  await expect(panel).toBeVisible();
  const bounds = await panel.boundingBox();
  expect(bounds!.height).toBeLessThan(480);
  expect(bounds!.y).toBeGreaterThan(48);
  await page.mouse.click(700, 600);
  await expect(panel).toBeHidden();
  await trigger.click();
  await panel.getByRole("link", { name: "Today", exact: true }).click();
  await expect(panel).toBeHidden();
  await expect(page).toHaveURL(/\/today$/);
  await page.getByLabel("Open command menu").click();
  await expect(page.getByLabel("Search pages, projects and tasks")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("Search pages, projects and tasks")).toBeHidden();
});

test("the Yatma mark opens Today and capture still opens Conversation", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/chat/legacy-thread");
  await expect(page).toHaveURL(/\/chat$/);
  await expect(page.getByLabel("Message Cogsworth")).toBeVisible();

  const navigation = page.getByRole("navigation", { name: "Workspace navigation" });
  await navigation.getByRole("link", { name: "Home", exact: true }).click();
  await expect(page).toHaveURL(/\/today$/);
  await expect(page.getByRole("heading", { name: "Today", exact: true })).toBeVisible();

  await navigation.getByRole("button", { name: "Create a task" }).click();
  await expect(page).toHaveURL(/\/chat$/);
  const capture = page.getByText("Capture", { exact: true });
  await expect(capture).toBeVisible();
  await page.setViewportSize({ width: 568, height: 320 });
  await page.getByPlaceholder("Type a change…").fill("Draft only\n".repeat(20));
  const close = page.getByRole("button", { name: "Close", exact: true });
  await expect(close).toBeInViewport({ ratio: 1 });
  await close.click();
  await expect(capture).toHaveCount(0);
  await expect(page.getByLabel("Message Cogsworth")).toBeVisible();
  await expect(page.getByText(/Draft only/)).toHaveCount(0);
});

test.describe("touch tablet", () => {
  test.use({ hasTouch: true, viewport: { width: 1024, height: 1366 } });

  test("docked navigation keeps Today actions available by tap", async ({ page }) => {
    await page.goto("/today");
    await expect(page.getByRole("navigation", { name: "Workspace navigation" })).toBeVisible();
    await addAdminOpening(page);
    await page.getByLabel("Open details: Mindfulness").tap();
    await expect(page.getByRole("dialog", { name: "Entry details" })).toBeVisible();
    await page.getByLabel("Close entry details").tap({ position: { x: 8, y: 8 } });
    await page.getByLabel("Playback actions for Mindfulness").tap();
    await expect(page.getByLabel("Start Mindfulness", { exact: true })).toBeVisible();
    await page.setViewportSize({ width: 820, height: 1180 });
    await page.getByLabel("Open workspace navigation").tap();
    await page.getByRole("link", { name: "Tasks", exact: true }).tap();
    await expect(page).toHaveURL(/\/tasks$/);
    await expect(page.getByRole("navigation", { name: "Workspace navigation" })).toBeHidden();
  });
});

test("Home keeps breaks and appended templates in the Today plan", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await button("More options").click();
  await button("Insert break").click();
  await expect(page.getByText("Break", { exact: true }).first()).toBeVisible();
  const mindfulness = page.getByText("Mindfulness", { exact: true });
  await expect(mindfulness).toHaveCount(0);
  await button("Templates").click();
  await button("Add Admin opening").click();
  await expect(button("Manage routines")).toBeHidden();
  await expect(mindfulness).toHaveCount(1);
  await button("Templates").click();
  await button("Manage routines").click();
  await page.getByLabel("Routine name").fill("My routine");
  await button("Save routine").click();
  await expect(button("My routine")).toBeVisible();
  await page.goto("/");
  await button("More options").click();
  await button("Templates").click();
  await button("Add My routine").click();
  await expect(mindfulness).toHaveCount(2);
  await page.goto("/");
  await expect(page).toHaveURL(/\/today$/);
  await expect(mindfulness).toHaveCount(2);
  await expect(page.getByText("Break", { exact: true }).first()).toBeVisible();
});

test(
  "Today opens rows directly and confirms removal on a phone",
  { tag: "@storyboard" },
  async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    await addAdminOpening(page);
    await button("More options").click();
    await button("Insert break").click();
    await button("Fewer options").click();
    const rest = button("Open details: Break");
    const activity = button("Open details: Mindfulness");
    const remove = button("Remove Mindfulness from today");
    await expect(rest).toBeVisible();
    await expect(button("Open Mindfulness")).toHaveCount(0);
    await expect(button("Open Break")).toHaveCount(0);
    await storyboard(page, "Remove activities and breaks", async (click) => {
      const editor = page.getByRole("dialog", { name: "Entry details" });
      await click(
        activity,
        "Click the activity row",
        "Edit the activity directly",
        editor,
        async () => {
          await expect(page.getByLabel("Entry title")).toHaveValue("Mindfulness");
        },
      );
      await click(
        button("Cancel"),
        "Close without saving",
        "The activity stays in place",
        activity,
        async () => {
          await expect(editor).toBeHidden();
        },
      );
      await click(
        remove,
        "Click − on Mindfulness",
        "Confirm before removing",
        button("Remove activity"),
      );
      await click(
        button("Keep in Today"),
        "Keep the activity",
        "Mindfulness stays in Today",
        activity,
      );
      await click(
        button("Remove Break from today"),
        "Click − on the break",
        "Choose whether to skip it",
        button("Skip break"),
      );
      await click(
        button("Skip break"),
        "Skip the break",
        "Only the three activities remain",
        page.getByText("Your stack · 3"),
        async () => {
          await expect(rest).toHaveCount(0);
          await expect(activity).toBeVisible();
        },
      );
      await click(
        remove,
        "Click − on Mindfulness",
        "The activity needs confirmation",
        button("Remove activity"),
      );
      await click(
        button("Remove activity"),
        "Remove the activity",
        "Two activities remain",
        page.getByText("Your stack · 2"),
        async () => {
          await expect(activity).toHaveCount(0);
        },
      );
    });
    await page.reload();
    await expect(page.getByText("Your stack · 2")).toBeVisible();
    await expect(activity).toHaveCount(0);
    await expect(rest).toHaveCount(0);
  },
);

test("task status dismisses on resize without changing the selection", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/tasks");
  const status = page.getByRole("button", { name: /^Open( tasks)?$/ });
  for (const width of [1280, 999, 1000, 699, 700, 699, 1080]) {
    await status.click();
    await expect(page.getByRole("radio", { name: "Completed" })).toBeVisible();
    await page.setViewportSize({ width, height: width === 1080 ? 1920 : 844 });
    await expect(page.getByRole("radio", { name: "Completed" })).toHaveCount(0);
    await expect(status).toBeFocused();
  }
});

test(
  "Today starts planning with the named assistant once",
  { tag: "@storyboard" },
  async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/settings");
    const name = page.getByLabel("Assistant name", { exact: true });
    let sends = 0;
    const reply = "How much time do you have today?";
    await page.route("**/_yatma/dev/openrouter/chat/completions", async (route) => {
      sends++;
      const { messages } = route.request().postDataJSON();
      expect(messages[0].content).toContain("Skill plan-today:");
      expect(messages.at(-1).content).toBe("/plan-today");
      await route.fulfill({
        json: { choices: [{ message: { role: "assistant", content: reply } }] },
      });
    });
    await name.fill("Pip");
    await page.reload();
    await expect(name).toHaveValue("Pip");
    await page.goto("/settings?section=ai-chat");
    await page.getByLabel("OpenRouter API key").fill("fake-yatma-planning-key");
    await page.getByText("Save API key", { exact: true }).click();
    await expect(page.getByText(/Key saved on this device/)).toBeVisible();
    const tab = (name: string) => page.getByRole("tab", { name, exact: true });
    await expect(tab("Pip")).toBeVisible();
    await tab("Today").click();
    const plan = page.getByRole("button", { name: "Plan today", exact: true });
    for (const width of [1280, 744, 390, 320]) {
      await page.setViewportSize({ width, height: 640 });
      await expect(plan).toBeInViewport();
      await expect(page.getByRole("button", { name: "Add task", exact: true })).toBeInViewport();
      await expect(page.getByRole("button", { name: "Insert break" })).toHaveCount(0);
    }
    const command = page.getByText("Plan my day", { exact: true });
    await storyboard(page, "Plan today with Pip", async (click) => {
      await click(
        plan,
        "Plan today",
        "Send the planning skill once",
        command.locator("../.."),
        async () => {
          await expect(page.getByRole("heading", { name: "Pip" })).toBeVisible();
          await expect(command).toBeVisible();
          await expect(page.getByText(reply, { exact: true })).toBeVisible();
          await expect(page.getByLabel("Message Pip")).toBeVisible();
          await expect(page.getByRole("button", { name: /Plan today|Wrap up/ })).toHaveCount(0);
        },
      );
    });
    await page.reload();
    await expect(command).toHaveCount(1);
    expect(sends).toBe(1);
  },
);

test(
  "first task goes from Today to Focus and completes without invented minutes",
  { tag: "@storyboard" },
  async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    const title = "Book the car service before the school holidays";
    const input = page.getByRole("textbox", { name: "New task title" });
    const start = button(`Start in Focus: ${title}`);
    const finish = button("Finish current task");
    const skip = button("Complete without logging time");
    await page.goto("/");
    await expect(page.getByText("0 tasks · 0 activities · 0 min", { exact: true })).toBeVisible();
    await storyboard(page, "Start a first task and finish without a time report", async (click) => {
      await click(button("Add task"), "Add a task", "The title field is ready", input);
      await input.fill(title);
      await click(
        button("Add to Today"),
        "Save to Today",
        "Start the new task directly",
        start,
        async () => {
          await expect(
            page.getByText("1 task · 0 activities · 30 min", { exact: true }),
          ).toBeVisible();
          await expect(page.getByLabel("Open details: " + title, { exact: true })).toHaveCount(1);
        },
      );
      await click(start, "Start in Focus", "The timer is running", button("Pause current task"));
      await click(finish, "Finish the task", "Time reporting is optional", skip);
      await click(button("Keep open"), "Cancel completion", "Focus keeps the task open", finish);
      await expect(page.getByText(/Completion cancelled/)).toHaveCount(0);
      await click(finish, "Finish again", "No time has been filled in", skip, async () => {
        await expect(page.getByLabel("Actual minutes for " + title)).toHaveValue("");
      });
      await click(
        skip,
        "Complete without logging time",
        "The stack is clear",
        page.getByText("Your stack is clear."),
      );
    });
    await page.goto("/tasks");
    await page.reload();
    await button("Open").click();
    await page.getByText("Completed", { exact: true }).click();
    await expect(page.getByLabel("Reopen " + title, { exact: true })).toBeVisible();
  },
);

test(
  "nested More screens go up one level and Focus closes to its opener",
  { tag: "@storyboard" },
  async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    const link = (name: string) => page.getByRole("link", { name, exact: true });
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    const back = button("Back to More");
    const sample = page.getByText("Sample project", { exact: true });
    await page.goto("/more");
    await expect(back).toHaveCount(0);
    await storyboard(page, "Back within More and close Focus", async (click) => {
      await click(link("Projects"), "Open Projects", "Back leads to More", back);
      await click(sample, "Open a project", "A detail header has its own arrow", button("Back"));
      await click(
        page.getByText("Overview", { exact: true }),
        "Switch to Overview",
        "The project remains open",
        button("Edit project properties"),
      );
      await click(
        button("Back"),
        "Return to Projects",
        "The project list is still here",
        button("New project"),
      );
      await click(back, "Return to More", "The tab destinations are available", link("Focus mode"));
      await click(
        link("Focus mode"),
        "Open Focus",
        "Close is available without starting a timer",
        button("Close Focus"),
      );
      await click(button("Close Focus"), "Close Focus", "Return to the same tab", link("Projects"));
    });
    await expect(page).toHaveURL(/\/more$/);
    await expect(back).toHaveCount(0);
  },
);

test("secondary tabs keep a parent on direct entry and across resizes", async ({ page }) => {
  const back = page.getByRole("button", { name: "Back to More" });
  for (const path of ["/contacts", "/routines", "/settings?section=ai-chat", "/projects"]) {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(path);
    await expect(back).toBeInViewport();
    await expect(page.getByRole("tab", { name: "More", selected: true })).toBeVisible();
    await expect(page.getByRole("tab", { selected: true })).toHaveCount(1);
    await page.setViewportSize({ width: 1024, height: 800 });
    await expect(back).toHaveCount(0);
    await page.setViewportSize({ width: 744, height: 1024 });
    await back.click();
    await expect(page).toHaveURL(/\/more$/);
  }
  for (const name of ["Today", "Cogsworth", "Tasks", "More"]) {
    await page.getByRole("tab", { name, exact: true }).click();
    await expect(page.getByRole("tab", { name, exact: true, selected: true })).toBeVisible();
    await expect(page.getByRole("tab", { selected: true })).toHaveCount(1);
    await expect(back).toHaveCount(0);
  }
});

test("direct details and dialogs have a safe exit without a previous screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [path, label, target] of [
    ["/project/missing/tasks", "Back", "/projects"],
    ["/contact/missing", "Back", "/contacts"],
    ["/page/missing", "Back", "/projects"],
    ["/focus", "Close Focus", "/today"],
  ] as const) {
    await page.goto(path);
    await page.getByRole("button", { name: label, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(target + "$"));
  }
  await page.goto("/task/missing");
  await page
    .getByRole("dialog", { name: "Task details" })
    .getByRole("button", { name: "Close task details" })
    .click();
  await expect(page).toHaveURL(/\/tasks$/);
});

test("closing nested Focus dialogs only dismisses the top screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await page.goto("/today");
  await button("Add task").click();
  await page.getByLabel("New task title").fill("Book courier");
  await button("Add to Today").click();
  await button("Start in Focus: Book courier").click();
  await button("Finish current task").click();
  const prompt = page.getByRole("dialog").filter({ has: button("Keep open") });
  await expect(prompt.getByRole("textbox")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(button("Keep open")).toHaveCount(0);
  await expect(button("Pause current task")).toBeVisible();
  await button("Close Focus").click();
  await expect(page).toHaveURL(/\/today$/);
  await expect(button("Return to Focus: Book courier")).toBeVisible();
});
