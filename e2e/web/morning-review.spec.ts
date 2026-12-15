import { expect, test } from "@playwright/test";

test("Home previews a review change and remembers completion after reload", async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 15, 10));
  await page.setViewportSize({ width: 1280, height: 880 });
  await page.goto("/tasks");
  await page.getByRole("button", { name: "Add task", exact: true }).click();
  await page.getByLabel("New task title").fill("Supplier quote");
  await page.getByLabel("Create task", { exact: true }).click();
  await page.getByLabel("Schedule Supplier quote for today").click();
  await page.getByRole("link", { name: /Home/ }).first().click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { name: "Good morning" })).toBeVisible();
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
  await expect(page.getByRole("button", { name: "Supplier quote", exact: true })).toBeVisible();
});

for (const [width, colorScheme] of [[390, "dark"], [744, "light"]] as const) {
  test(`Home offers the morning review at the cutoff at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.clock.setFixedTime(new Date(2026, 11, 15, 7, 59));
    await page.goto("/");
    await expect(page.getByRole("button", { name: "Review plan" })).toBeVisible();
    await page.clock.setFixedTime(new Date(2026, 11, 15, 8));
    await expect(page.getByRole("heading", { name: "Good morning" })).toBeVisible();
    await page.getByRole("button", { name: "Review today's tasks" }).click();
    const mic = page.getByRole("button", { name: "Record review" });
    await expect(mic).toBeVisible();
    const bounds = (await mic.boundingBox())!;
    expect(bounds.width).toBeGreaterThanOrEqual(44);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
    await expect(page.getByLabel("Review transcript")).toBeVisible();
  });
}
