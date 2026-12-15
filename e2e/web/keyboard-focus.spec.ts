import { expect, test } from "@playwright/test";
import { scheduleToday } from "./task-rows";

test("Quick switch has a moving indicator and a reversible keyboard loop", async ({ page }) => {
  await page.goto("/chat");
  const composer = page.getByLabel("Message Yatma");
  await expect(composer).toBeFocused();
  await page.keyboard.press("Control+k");
  const search = page.getByRole("combobox", { name: "Search pages, projects and tasks" });
  await expect(search).toBeFocused();
  const active = page.getByRole("option", { selected: true });
  await expect(active).toContainText("Today");
  await page.keyboard.press("ArrowDown");
  await expect(active).toContainText("Conversation");
  await page.keyboard.press("ArrowDown");
  await expect(active).toContainText("Tasks");
  await expect(active).toHaveCSS("outline-style", "solid");
  await expect(search).toHaveAttribute("aria-activedescendant", "workspace-result-2");
  await page.keyboard.press("Tab");
  await expect(active).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(active).toContainText("Routines");
  await expect(active).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Dismiss quick switch")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(search).toBeFocused();
  await search.fill("zzz nonexistent");
  await expect(search).not.toHaveAttribute("aria-activedescendant");
  await page.keyboard.press("Shift+Tab");
  await expect(page.getByLabel("Dismiss quick switch")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(composer).toBeFocused();
  await page.keyboard.press("Meta+k");
  await search.fill("Tasks");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("textbox", { name: "Search tasks" })).toBeFocused();
});

test("navigation enters the selected screen and skips inactive tabs", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation");
  await nav.getByRole("link", { name: "Tasks", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Search tasks" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Filter", exact: true })).toBeFocused();
  await expect(page.getByRole("button", { name: "Filter", exact: true })).toHaveCSS(
    "outline-width",
    "3px",
  );
  await nav.getByRole("link", { name: "Today" }).click();
  await expect(page.getByRole("heading", { name: "Today", exact: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Open focus mode", { exact: true })).toBeFocused();
  await nav.getByRole("link", { name: "Settings" }).click();
  await expect(page.locator('[data-workspace-title="true"]').filter({ hasText: /^Settings$/ })).toBeFocused();
  await nav.getByRole("link", { name: "Settings" }).focus();
  const appearance = page.getByRole("tab", { name: "Appearance", selected: true });
  await expect(appearance).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(appearance).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Pine accent")).toBeFocused();
  await nav.getByRole("link", { name: "Conversation" }).click();
  await expect(page.getByLabel("Message Yatma")).toBeFocused();
});

test("a drawer opens at the current page and returns focus on Escape", async ({ page }) => {
  await page.setViewportSize({ width: 834, height: 1194 });
  await page.goto("/today");
  const trigger = page.getByLabel("Open workspace navigation");
  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("link", { name: "Today", exact: true })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("link", { name: "Today", exact: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Conversation", exact: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("textbox", { name: "Search tasks" })).toBeFocused();
});

test("settings groups are one Tab stop each", async ({ page }) => {
  await page.goto("/settings");
  await expect(page.locator('[data-workspace-title="true"]').filter({ hasText: /^Settings$/ })).toBeFocused();
  const appearance = page.getByRole("tab", { name: "Appearance", selected: true });
  await expect(appearance).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(appearance).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Pine accent")).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByLabel("Ocean accent")).toBeFocused();
  await expect(page.getByRole("radio", { name: "Ocean accent", checked: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("radio", { name: "Match accent", checked: true })).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("radio", { name: "Neutral surfaces", checked: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("radio", { name: /appearance$/, checked: true })).toBeFocused();
});

test("settings apply matching and independent palettes to workspace chrome", async ({ page }) => {
  await page.goto("/settings");
  const sidebar = page.getByRole("navigation", { name: "Workspace navigation" });
  await page.getByRole("radio", { name: "Light appearance" }).click();
  const originalChrome = await sidebar.evaluate(
    (element) => getComputedStyle(element).backgroundColor,
  );
  await page.getByRole("radio", { name: "Ocean accent" }).click();
  await expect(sidebar).not.toHaveCSS("background-color", originalChrome);

  await page.getByRole("radio", { name: "Rose surfaces" }).click();
  const roseChrome = await sidebar.evaluate((element) => getComputedStyle(element).backgroundColor);
  await page.getByRole("radio", { name: "Teal accent" }).click();
  await expect(sidebar).toHaveCSS("background-color", roseChrome);

  await page.reload();
  await expect(page.getByRole("radio", { name: "Teal accent", checked: true })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Rose surfaces", checked: true })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Light appearance", checked: true })).toBeVisible();
  await expect(sidebar).toHaveCSS("background-color", roseChrome);
});

test("opening task details through Quick switch returns to the original field", async ({
  page,
}) => {
  await page.goto("/tasks");
  const field = page.getByRole("textbox", { name: "Search tasks" });
  await expect(field).toBeFocused();
  await page.keyboard.press("Control+k");
  await page.getByLabel("Search pages, projects and tasks").fill("Welcome to Yatma");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("option", { selected: true })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("dialog", { name: "Task details" }).getByLabel("Close task details"),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(field).toBeFocused();
});

test("command suggestions release Tab after completion and allow reverse navigation", async ({
  page,
}) => {
  await page.goto("/chat");
  const composer = page.getByLabel("Message Yatma");
  await composer.fill("/");
  const active = page.getByRole("option", { selected: true });
  await expect(active).toContainText("/list");
  await page.keyboard.press("ArrowDown");
  await expect(active).toContainText("/search");
  await page.keyboard.press("Escape");
  await expect(active).toHaveCount(0);
  await composer.fill("/li");
  await page.keyboard.press("Tab");
  await expect(composer).toHaveValue("/list");
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Dictate", { exact: true })).toBeFocused();
  await composer.fill("/se");
  await page.keyboard.press("Shift+Tab");
  await expect(composer).not.toBeFocused();
  await expect(composer).toHaveValue("/se");
});

test("Today task details return keyboard focus to the originating row", async ({ page }) => {
  await page.goto("/tasks");
  await scheduleToday(page, "Welcome to Yatma");
  await page.goto("/chat");
  await expect(page.getByLabel("Message Yatma")).toBeVisible();
  await expect(page.getByLabel(/^Updates from Yatma for /)).toHaveCount(0);
  await page.getByRole("link", { name: "Open Today", exact: true }).press("Enter");
  await expect(page.getByRole("heading", { name: "Today", exact: true })).toBeFocused();
  const row = page.getByRole("link", { name: "Open details: Welcome to Yatma", exact: true });
  await row.press("Enter");
  await expect(
    page.getByRole("dialog", { name: "Task details" }).getByLabel("Close task details"),
  ).toBeFocused();
  await expect(page.getByLabel("Task name")).toHaveValue("Welcome to Yatma");
  await page.keyboard.press("Escape");
  await expect(row).toBeFocused();
});
