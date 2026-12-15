import { expect, test } from "@playwright/test";

test("one person across projects, personal notes, and expectations outside Today", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const link = (name: string) => page.getByRole("link", { name, exact: true });
  const text = (value: string) => page.getByText(value, { exact: true }).filter({ visible: true });
  await page.goto("/projects");
  for (const title of ["Garden", "House"]) {
    await page.getByLabel("New project", { exact: true }).click();
    await page.getByPlaceholder("Project title").fill(title);
    await text("Create").click();
    await expect(text(title)).toBeVisible();
  }
  await text("Garden").click();
  await text("Overview").click();
  await button("Add contact").click();
  await button("New contact").click();
  await page.getByLabel("Name", { exact: true }).fill("Sam Green");
  await page.getByLabel("Email addresses (optional)").fill("Sam@Example.com, SAM+work@example.com");
  await button("Save contact").click();
  await expect(button("Edit contact")).toBeVisible();
  await button("Add note").click();
  await page.getByLabel("Note", { exact: true }).fill("Call before delivery");
  await button("Save note").click();
  await expect(text("Call before delivery")).toBeVisible();
  await button("Add expectation").click();
  await page.getByLabel("What are you waiting for?").fill("Fence quote");
  await page.getByLabel("Due date (optional)").fill("2026-02-31");
  await button("Save expectation").click();
  await expect(page.getByRole("alert")).toContainText("valid date");
  await page.getByLabel("Due date (optional)").fill("2020-01-01");
  await button("Save expectation").click();
  await expect(button("Mark received")).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("contact.png") });
  await page.reload();
  await expect(text("Fence quote")).toBeVisible();
  await page.goto("/projects");
  await text("House").click();
  await text("Overview").click();
  await button("Add contact").click();
  await button("Link Sam Green").click();
  await link("Open contact Sam Green").click();
  await expect(text("Nothing outstanding.")).toBeVisible();
  await expect(text("Call before delivery")).toHaveCount(0);
  await button("All").click();
  await expect(text("Call before delivery")).toBeVisible();
  await button("Add note").click();
  await page.getByLabel("Note", { exact: true }).fill("Prefers calls on Mondays");
  await button("Save note").click();
  await expect(text("Prefers calls on Mondays")).toBeVisible();
  await button("Garden").click();
  await expect(text("Prefers calls on Mondays")).toHaveCount(0);
  await button("Edit note").click();
  await page.getByRole("radio", { name: "Project: House" }).click();
  await button("Save note").click();
  await expect(text("Call before delivery")).toBeVisible();
  await expect(text("Nothing outstanding.")).toBeVisible();
  await button("Garden").click();
  await expect(text("No notes yet.")).toBeVisible();
  await page.goto("/");
  await link("Waiting for · 1 due").click();
  await text("Fence quote").click();
  await button("Mark received").click();
  await expect(button("Reopen")).toBeVisible();
  await page.goto("/");
  await expect(page.getByRole("tab", { name: "More" })).toBeVisible();
  await expect(link("Waiting for · 1 due")).toHaveCount(0);
  await page.getByRole("tab", { name: "More" }).click();
  await link("Contacts").click();
  await expect(text("Waiting for · 0")).toBeVisible();
  await page.getByLabel("Find a contact").fill("SAM+work");
  await link("Open contact Sam Green").click();
  await button("Reopen").click();
  await expect(button("Mark received")).toBeVisible();
  await page.goto("/tasks");
  await expect(page.getByLabel("Open task: Welcome to Yatma")).toBeVisible();
  await expect(page.getByLabel("Open task: Fence quote")).toHaveCount(0);
});

test("desktop directory supports standalone contacts and protects email identity", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const contacts = page
    .getByRole("navigation")
    .getByRole("link", { name: "Contacts", exact: true });
  for (const name of ["Alex", "Robin"]) {
    await contacts.click();
    await button("New contact").click();
    await page.getByLabel("Name", { exact: true }).fill(name);
    await page.getByLabel("Email addresses (optional)").fill("alex@example.com");
    await button("Save contact").click();
    if (name === "Alex") await expect(button("Edit contact")).toBeVisible();
  }
  await expect(page.getByRole("alert")).toContainText("already belongs to Alex");
  await page.getByLabel("Email addresses (optional)").fill("");
  await button("Save contact").click();
  await button("Add expectation").click();
  await page.getByLabel("What are you waiting for?").fill("Lunch suggestion");
  await button("Save expectation").click();
  await expect(page.getByText(/Waiting since/)).toBeVisible();
  await button("Edit expectation").click();
  await page.getByLabel("What are you waiting for?").fill("Lunch venue");
  await button("Save expectation").click();
  await expect(page.getByText("Lunch venue", { exact: true })).toBeVisible();
  await button("Edit contact").click();
  await button("Remove contact").click();
  await button("Confirm removal").click();
  await expect(page.getByRole("link", { name: "Open contact Alex" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open contact Robin" })).toHaveCount(0);
});
