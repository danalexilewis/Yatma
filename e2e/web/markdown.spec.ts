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

test("browser dev links a folder across reload and leaves its documents on disconnect", async ({
  page,
}) => {
  // Automate the picker boundary with a real, structured-cloneable directory handle.
  await page.addInitScript(() => {
    Object.defineProperty(FileSystemHandle.prototype, "queryPermission", {
      value: async () => sessionStorage.getItem("folder-permission-expired") ? "prompt" : "granted",
    });
    Object.defineProperty(window, "showDirectoryPicker", {
      value: async () => {
        sessionStorage.removeItem("folder-permission-expired");
        const root = await navigator.storage.getDirectory();
        return root.getDirectoryHandle("picked-workspace", { create: true });
      },
    });
  });
  await page.goto("/tasks");
  await expect(page.getByLabel("Open task: Welcome to Yatma")).toBeVisible();
  const lookup = page.waitForResponse("**/_yatma/dev/cloud-folders");
  await page.goto("/settings?section=storage");
  expect((await lookup).ok()).toBe(true);
  await expect(page.getByRole("link", { name: "iCloud Drive setup" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Dropbox setup" })).toBeVisible();
  await expect(page.getByRole("link", { name: "OneDrive setup" })).toBeVisible();
  await page.getByRole("button", { name: "Choose workspace folder" }).click();
  await expect(page.getByText(/Using picked-workspace/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/Using picked-workspace/)).toBeVisible();
  await page.evaluate(() => sessionStorage.setItem("folder-permission-expired", "1"));
  await page.reload();
  await expect(page.getByText(/Choose the same folder to reopen your workspace/)).toBeVisible();
  await page.getByRole("button", { name: "Reconnect folder" }).click();
  await expect(page.getByText(/Using picked-workspace/)).toBeVisible();

  await page.goto("/tasks");
  await page.getByRole("button", { name: "Add task", exact: true }).click();
  await page.getByLabel("New task title").fill("Written to the linked folder");
  await page.getByLabel("Create task", { exact: true }).click();
  await expect(page.getByLabel("Open task: Written to the linked folder")).toBeVisible();

  await page.goto("/settings?section=storage");
  await page.getByRole("button", { name: "Disconnect folder" }).click();
  await expect(page.getByRole("button", { name: "Choose workspace folder" })).toBeEnabled();
  const titles = await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const picked = await root.getDirectoryHandle("picked-workspace");
    const tasks = await picked.getDirectoryHandle("tasks");
    const contents: string[] = [];
    for await (const [, handle] of tasks.entries()) {
      if (handle instanceof FileSystemFileHandle) contents.push(await (await handle.getFile()).text());
    }
    return contents;
  });
  expect(titles).toEqual(expect.arrayContaining([
    expect.stringContaining("Welcome to Yatma"),
    expect.stringContaining("Written to the linked folder"),
  ]));
  await page.goto("/tasks");
  await expect(page.getByLabel("Open task: Written to the linked folder")).toBeVisible();
});
