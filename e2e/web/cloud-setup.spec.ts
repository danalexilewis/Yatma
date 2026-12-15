import { expect, test } from "@playwright/test";
import { storyboard } from "./storyboard";

test("plan locally or go directly to AI chat setup", { tag: "@storyboard" }, async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  let requests = 0;
  await page.route("**/_yatma/dev/openrouter/chat/completions", async (route) => {
    requests++;
    await route.abort();
  });
  await page.goto("/today");
  const plan = page.getByRole("button", { name: "Plan today", exact: true });
  const pick = page.getByRole("link", { name: "Pick tasks" });
  const setup = page.getByRole("link", { name: "Set up AI chat" });
  const schedule = page.getByLabel("Schedule Welcome to Yatma for today", { exact: true });
  const key = page.getByLabel("OpenRouter API key", { exact: true });
  await storyboard(page, "Plan locally without an AI key", async (click) => {
    await click(plan, "Plan today", "Choose how to plan", pick, async () => {
      await expect(setup).toBeVisible();
      await expect(page.getByLabel("Dictate", { exact: true })).toHaveCount(0);
    });
    await click(pick, "Pick tasks", "Choose a task for today", schedule);
    await click(
      schedule,
      "Schedule a task",
      "The task is on Today",
      page.getByLabel("Unschedule Welcome to Yatma from Today", { exact: true }),
    );
    await click(plan, "Plan today again", "AI setup remains optional", setup);
    await click(setup, "Set up AI chat", "Open AI chat settings", key, async () => {
      await expect(page.getByText("Usage today")).toHaveCount(0);
    });
  });
  await page.goto("/chat");
  await expect(page.getByRole("heading", { name: "Your tasks live on this device" })).toBeVisible();
  await expect(page.getByText(/\/plan-today|Plan my day/)).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Account settings" })).toHaveCount(0);
  expect(requests).toBe(0);
  await page.goto("/sign-in");
  await expect(page.getByText("Local workspace")).toBeVisible();
  await expect(page.getByRole("button", { name: "Export task history" })).toBeVisible();
  await expect(page.getByText(/Clerk|Cloudflare|Check sync connection|unavailable/)).toHaveCount(0);
});
