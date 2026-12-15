import { expect, type Page } from "@playwright/test";

/** Use the same row shortcuts as a pointer or touch user, then wait for the committed date. */
export async function scheduleToday(page: Page, title: string) {
  const row = page.getByLabel(`Open task: ${title}`, { exact: true });
  await expect(row).toBeVisible();
  const more = page.getByLabel(`Actions for ${title}`, { exact: true });
  if (await more.isVisible()) await more.click();
  else await row.hover();
  await page.getByLabel(`Schedule ${title} for today`, { exact: true }).click();
  await expect(row).toContainText(/Scheduled \d{4}-\d{2}-\d{2}/);
}

/** Opt into a known routine for tests that need existing activities. */
export async function addAdminOpening(page: Page) {
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await button("More options").click();
  await button("Templates").click();
  await button("Add Admin opening").click();
  await expect(button("Open details: Mindfulness")).toBeVisible();
  await button("Fewer options").click();
}
