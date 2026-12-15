import { expect, test } from "@playwright/test";

test("resizing preserves drafts and adapts workspace navigation", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto("/");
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

test.describe("touch tablet", () => {
  test.use({ hasTouch: true, viewport: { width: 1024, height: 1366 } });

  test("docked navigation keeps Today actions available by tap", async ({ page }) => {
    await page.goto("/today");
    await expect(page.getByRole("navigation", { name: "Workspace navigation" })).toBeVisible();
    await page.getByLabel("Open details: Mindfulness").tap();
    await expect(page.getByLabel("Start Mindfulness", { exact: true })).toBeVisible();
    await page.setViewportSize({ width: 820, height: 1180 });
    await page.getByLabel("Open workspace navigation").tap();
    await page.getByRole("link", { name: "Tasks", exact: true }).tap();
    await expect(page).toHaveURL(/\/tasks$/);
    await expect(page.getByRole("navigation", { name: "Workspace navigation" })).toBeHidden();
  });
});
