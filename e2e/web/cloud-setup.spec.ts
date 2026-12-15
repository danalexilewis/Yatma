import { expect, test } from "@playwright/test";

test("cloud setup explains ownership and remains available after choosing local tasks", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto("/");
  const welcome = page.getByRole("heading", { name: "Your agent runs in the cloud" });
  await expect(welcome).toBeInViewport();
  await expect(page.getByText(/Yatma doesn’t host your workspace/)).toBeVisible();
  await expect(page.getByText(/even if your phone goes offline/)).toBeVisible();
  const setup = page.getByRole("link", { name: "Set up cloud storage" });
  await setup.click();
  await expect(page.getByRole("heading", { name: "Set up cloud storage" })).toBeInViewport();
  await expect(page.getByText(/Clerk handles your Yatma sign-in/)).toBeVisible();
  await expect(page.getByText(/After signing in, connect your own Cloudflare/)).toBeVisible();
  await expect(page.getByText(/publishable key|rebuild the app/i)).toHaveCount(0);
  await expect(page.getByText(/Thank you, Cloudflare/)).toBeInViewport();
  await page.getByRole("button", { name: "Back to Yatma" }).click();
  await page.getByRole("button", { name: "Maybe later" }).click();
  await expect(welcome).toHaveCount(0);
  await page.reload();
  await expect(page.getByLabel("Message Yatma")).toBeVisible();
  await expect(welcome).toHaveCount(0);
  await page.goto("/settings");
  await setup.click();
  await page.getByRole("button", { name: "Close cloud setup" }).click();
  await expect(page).toHaveURL(/\/settings$/);
});
