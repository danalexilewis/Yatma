import { expect, test } from "@playwright/test";

test("settings sidebar supports keyboard navigation and lists only low-cost chat models", async ({
  page,
}) => {
  await page.goto("/settings?section=retired");
  const menu = page.getByRole("tablist", { name: "Settings sections" });
  const panel = page.getByRole("tabpanel", { name: "Appearance" });
  const appearance = menu.getByRole("tab", { name: "Appearance", selected: true });
  await expect(appearance).toBeVisible();
  await expect(panel.getByLabel("Pine accent")).toBeVisible();
  const left = await menu.boundingBox();
  const right = await panel.boundingBox();
  expect(left!.x + left!.width).toBeLessThan(right!.x);
  await appearance.focus();
  await page.keyboard.press("End");
  await expect(menu.getByRole("tab", { name: "Account", selected: true })).toBeFocused();
  await page.keyboard.press("Home");
  await expect(appearance).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(menu.getByRole("tab", { name: "Morning review", selected: true })).toBeFocused();
  await expect(page.getByLabel("Show morning review prompt")).toBeVisible();
  await menu.getByRole("tab", { name: "AI chat" }).click();
  await expect(page).toHaveURL(/section=ai-chat/);
  await expect(page.getByLabel("Show morning review prompt")).toBeHidden();
  await expect(page.getByText("Usage today")).toHaveCount(0);
  const model = page.getByRole("button", { name: "OpenRouter model" });
  await expect(model).toContainText("GPT-4o mini");
  await model.click();
  const options = page.getByRole("radio");
  await expect(options).toHaveCount(2);
  await expect(options.first()).toHaveAccessibleName("Solar Mini 4.5 — $0.01 / $0.04");
  await expect(options.last()).toHaveAccessibleName("GPT-4o mini — $0.15 / $0.60");
  await options.first().click();
  await expect(model).toContainText("Solar Mini 4.5");
  await page.getByLabel("OpenRouter API key").fill("fake-local-test-key");
  await page.getByRole("button", { name: "Save API key" }).click();
  await expect(page.getByText(/Key saved on this device/)).toBeVisible();
  await page.reload();
  await expect(model).toContainText("Solar Mini 4.5");
});

test("phone settings use a grouped menu and retain the current section on resize", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto("/settings");
  await page.getByRole("button", { name: "Settings section, Appearance" }).click();
  for (const group of ["Preferences", "Conversation", "Workspace"]) {
    await expect(page.getByText(group, { exact: true })).toBeVisible();
  }
  await page.getByRole("radio", { name: "AI chat" }).click();
  await expect(page.getByRole("button", { name: "Settings section, AI chat" })).toBeVisible();
  const key = page.getByLabel("OpenRouter API key");
  await key.fill("unsaved");
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.getByRole("tab", { name: "AI chat", selected: true })).toBeVisible();
  await expect(key).toHaveValue("unsaved");
  await page.getByRole("tab", { name: "Morning review" }).click();
  const startTime = page.getByLabel(/Morning review start time/);
  await startTime.fill("07:15");
  await page.getByRole("tab", { name: "AI chat" }).click();
  await expect(key).toHaveValue("");
  await page.getByRole("tab", { name: "Morning review" }).click();
  await expect(startTime).toHaveValue("07:15");
});

test("resizing an open section picker focuses the selected sidebar tab", async ({ page }) => {
  await page.setViewportSize({ width: 679, height: 844 });
  await page.goto("/settings?section=skills");
  await page.getByLabel("Settings section, Skills").click();
  await expect(page.getByRole("radio", { name: "Skills" })).toBeVisible();
  await page.setViewportSize({ width: 680, height: 844 });
  await expect(page.getByRole("tab", { name: "Skills", selected: true })).toBeFocused();
});
