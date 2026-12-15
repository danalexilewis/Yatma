import { expect, test } from "@playwright/test";

test("an editor change in a task file becomes one event across reloads", async ({ page }) => {
  await page.goto("/tasks");
  await expect(page.getByLabel("Open task: Welcome to Yatma")).toBeVisible();
  await page.evaluate(() =>
    navigator.locks.request("yatma:database-operation", async () => {
      const root = await navigator.storage.getDirectory();
      const folders = await root.getDirectoryHandle("workspaces");
      const personal = await folders.getDirectoryHandle("personal");
      const tasks = await personal.getDirectoryHandle("tasks");
      const meta = await personal.getDirectoryHandle(".yatma");
      const file = await meta.getFileHandle("state.json");
      const state = JSON.parse(await (await file.getFile()).text());
      const event = state.events.find((e: { title: string }) => e.title === "Welcome to Yatma");
      const task = await tasks.getFileHandle(event.taskId + ".md");
      const text = await (await task.getFile()).text();
      if (!text.includes("version: 2")) throw Error("Expected v2 Markdown document");
      const writer = await task.createWritable();
      await writer.write(text.replace("Welcome to Yatma", "Edited in Markdown"));
      await writer.close();
    }),
  );
  for (let i = 0; i < 2; i++) {
    await page.reload();
    await expect(page.getByLabel("Open task: Edited in Markdown")).toBeVisible();
  }
  const count = await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const folders = await root.getDirectoryHandle("workspaces");
    const personal = await folders.getDirectoryHandle("personal");
    const meta = await personal.getDirectoryHandle(".yatma");
    const file = await meta.getFileHandle("state.json");
    const state = JSON.parse(await (await file.getFile()).text());
    return state.events.filter(
      (event: { set?: { title: string } }) => event.set?.title === "Edited in Markdown",
    ).length;
  });
  expect(count).toBe(1);
});

test("a committed Markdown task reaches another tab and survives closing the writer", async ({
  page,
  context,
}) => {
  await page.goto("/tasks");
  await expect(page.getByLabel("Open task: Welcome to Yatma")).toBeVisible();
  const writer = await context.newPage();
  await writer.goto("/tasks");
  await writer.getByRole("button", { name: "Add task", exact: true }).click();
  await writer.getByLabel("New task title").fill("Two tabs");
  await writer.getByLabel("Create task", { exact: true }).click();
  await expect(page.getByLabel("Open task: Two tabs")).toBeVisible();
  await writer.close();
  await page.reload();
  await expect(page.getByLabel("Open task: Two tabs")).toBeVisible();
});
