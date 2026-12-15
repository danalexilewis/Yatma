import { expect, test } from "@playwright/test";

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
    const labels = ["Today", width < 480 ? "Chat" : "Conversation", "Tasks", "More"];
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
  await bar.getByRole("tab", { name: "Conversation" }).click();
  await expect(page.getByLabel("Message Yatma")).toBeVisible();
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
  const draft = page.getByLabel("Message Yatma");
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
  await panel.getByRole("link", { name: "Conversation", exact: true }).click();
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
  await expect(page.getByLabel("Message Yatma")).toBeVisible();

  const navigation = page.getByRole("navigation", { name: "Workspace navigation" });
  await navigation.getByRole("link", { name: "Home", exact: true }).click();
  await expect(page).toHaveURL(/\/today$/);
  await expect(page.getByRole("heading", { name: "Today", exact: true })).toBeVisible();

  await navigation.getByRole("button", { name: "Create a task" }).click();
  await expect(page).toHaveURL(/\/chat$/);
  await expect(page.getByText("Capture", { exact: true })).toBeVisible();
});

test.describe("touch tablet", () => {
  test.use({ hasTouch: true, viewport: { width: 1024, height: 1366 } });

  test("docked navigation keeps Today actions available by tap", async ({ page }) => {
    await page.goto("/today");
    await expect(page.getByRole("navigation", { name: "Workspace navigation" })).toBeVisible();
    await page.getByLabel("Open details: Mindfulness").tap();
    await expect(page.getByRole("dialog", {name: "Entry details"})).toBeVisible();
    await page.getByLabel("Close entry details").tap({position: {x: 8, y: 8}});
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
  await button("Insert break").click();
  await expect(page.getByText("Break", { exact: true }).first()).toBeVisible();
  const mindfulness = page.getByText("Mindfulness", { exact: true });
  const before = await mindfulness.count();
  await button("Templates").click();
  await button("Add Admin opening").click();
  await expect(button("Manage routines")).toBeHidden();
  await expect(mindfulness).toHaveCount(before);
  await button("Templates").click();
  await button("Manage routines").click();
  await page.getByLabel("Routine name").fill("My routine");
  await button("Save routine").click();
  await expect(button("My routine")).toBeVisible();
  await page.goto("/");
  await button("Templates").click();
  await button("Add My routine").click();
  await expect(mindfulness).toHaveCount(before + 1);
  await page.goto("/");
  await expect(page).toHaveURL(/\/today$/);
  await expect(mindfulness).toHaveCount(before + 1);
  await expect(page.getByText("Break", { exact: true }).first()).toBeVisible();
});
