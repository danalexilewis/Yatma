import { expect, test } from "@playwright/test";

test("local storage welcome and account settings remain available", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto("/chat");
  const welcome = page.getByRole("heading", { name: "Your tasks live on this device" });
  await expect(welcome).toBeInViewport();
  await expect(page.getByText(/Yatma saves your tasks as Markdown/)).toBeVisible();
  await expect(page.getByText(/Hosted agent connections are unavailable/)).toBeVisible();
  const setup = page.getByRole("link", { name: "Account settings" });
  await setup.click();
  await expect(page.getByRole("heading", { name: "Account settings" })).toBeInViewport();
  await expect(page.getByText(/Clerk handles your Yatma sign-in/)).toBeVisible();
  await expect(page.getByText(/Your task files stay on this device/)).toBeVisible();
  await expect(page.getByText(/publishable key|rebuild the app/i)).toHaveCount(0);
  await expect(page.getByText(/Thank you, Cloudflare/)).toBeInViewport();
  await page.getByRole("button", { name: "Back to Yatma" }).click();
  await page.getByRole("button", { name: "Maybe later" }).click();
  await expect(welcome).toHaveCount(0);
  await page.reload();
  await expect(page.getByLabel("Message Cogsworth")).toBeVisible();
  await expect(welcome).toHaveCount(0);
  await page.goto("/settings?section=account");
  await setup.click();
  await page.getByRole("button", { name: "Close cloud setup" }).click();
  await expect(page).toHaveURL(/\/settings\?section=account$/);
});
