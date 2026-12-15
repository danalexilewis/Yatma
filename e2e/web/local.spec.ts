import { storyboard } from "./storyboard";
import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { scheduleToday } from "./task-rows";

async function createTask(page: Page, title: string) {
  await page.goto("/tasks");
  await page.getByRole("button", { name: /Add task$/ }).click();
  await page.getByLabel("New task title").fill(title);
  await page.getByLabel("Create task", { exact: true }).click();
  await expect(page.getByLabel(`Open task: ${title}`).last()).toBeVisible();
}

async function send(page: Page, message: string) {
  await page.getByLabel("Message Cogsworth").fill(message);
  await page.getByLabel("Send", { exact: true }).click();
}

test("task edits and completion survive switching views and reload", async ({ page }) => {
  const title = "Order paper";
  await createTask(page, "Order supplies");
  await page.getByLabel("Open task: Order supplies").click();
  await page.getByLabel("Task name").fill(title);
  await page.getByLabel("Task name").blur();
  await page.keyboard.press("Escape");
  await expect(page.getByLabel(`Open task: ${title}`).last()).toBeVisible();
  await scheduleToday(page, title);
  await expect(page.getByRole("status").filter({ hasText: `Added to Today · ${title}` })).toBeVisible();
  await page.goto("/chat");
  await send(page, "/list");
  await expect(page).toHaveURL(/\/today$/);
  await page.getByLabel(`Open details: ${title}`).click();
  await expect(page.getByLabel("Task name")).toHaveValue(title);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Task details" })).toHaveCount(0);
  await page.goto("/tasks");
  await page.getByLabel(`Complete ${title}`).click();
  await page.getByLabel(`Actual minutes for ${title}`).fill("12");
  await page.getByRole("button", { name: "Save and complete" }).click();
  await expect(page.getByLabel(`Complete ${title}`)).toHaveCount(0);
  await page.goto("/chat");
  await expect(page.getByText("0 tasks · 0 activities · 0 min")).toBeVisible();
  await page.goto("/tasks");
  await page.getByRole("button", { name: "Open tasks" }).click();
  await page.getByText("Completed", { exact: true }).click();
  await page.getByLabel(`Reopen ${title}`).click();
  await expect(page.getByLabel(`Reopen ${title}`)).toHaveCount(0);
  await page.reload();
  await expect(page.getByLabel(`Complete ${title}`)).toBeVisible();
});

test("search opens the saved task and handles empty results", async ({ page }) => {
  await createTask(page, "Research seagrass");
  await page.goto("/chat");
  await send(page, "/search no-such-item");
  await expect(page.getByText(/Nothing in past conversations/)).toBeVisible();
  await page.getByLabel("Close search results").click();
  await send(page, "/search seagrass");
  await page.getByRole("link", { name: /^Research seagrass\./ }).click();
  await expect(page.getByLabel("Task name")).toHaveValue("Research seagrass");
});

test("a scripted model tool saves one task and exports the journal", async ({ page }) => {
  let calls = 0;
  await page.route("**/_yatma/dev/openrouter/chat/completions", async (route) => {
    const message =
      ++calls === 1
        ? {
            role: "assistant",
            content: "",
            tool_calls: [
              {
                id: "call-1",
                type: "function",
                function: {
                  name: "apply_changes",
                  arguments: JSON.stringify({
                    reason: "Requested",
                    ops: [{ op: "create_task", title: "Buy tī bags" }],
                  }),
                },
              },
            ],
          }
        : { role: "assistant", content: "Saved the shopping task." };
    await route.fulfill({ json: { choices: [{ message }] } });
  });
  await page.goto("/chat");
  await send(page, "Add a shopping task");
  await expect(page.getByText("Saved the shopping task.", { exact: true })).toBeVisible();
  expect(calls).toBe(2);
  await page.goto("/tasks");
  await expect(page.getByLabel("Open task: Buy tī bags")).toHaveCount(1);
  await page.goto("/settings?section=account");
  const pending = page.waitForEvent("download");
  await page.getByText("Export task history", { exact: true }).click();
  const download = await pending;
  expect(download.suggestedFilename()).toMatch(/^yatma-events-\d+\.jsonl$/);
  const body = await readFile(await download.path(), "utf8");
  const events = body
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
  expect(
    events.filter((event) => event.type === "task.created" && event.title === "Buy tī bags"),
  ).toHaveLength(1);
});

test("descriptions, checklist and priority survive reopening", async ({ page }) => {
  await createTask(page, "Travel");
  await page.getByLabel("Open task: Travel").click();
  await page.getByLabel("Task description").fill("Plan the route");
  await page.getByLabel("Task description").blur();
  await page.getByLabel("Add todo", { exact: true }).click();
  await page.getByLabel("Todo text").fill("Map");
  await page.getByLabel("Save todo").click();
  await page.getByRole("checkbox", { name: "Map" }).click();
  await expect(page.getByRole("checkbox", { name: "Map" })).toBeChecked();
  await page.getByLabel("Edit todo: Map").click();
  await page.getByLabel("Todo text").fill("Pack map");
  await page.getByLabel("Save todo").click();
  await expect(page.getByRole("checkbox", { name: "Pack map" })).toBeChecked();
  await page.getByLabel("Due date", { exact: true }).fill("2032-02-30");
  await page.getByLabel("Save due date").click();
  await expect(page.getByText(/Enter a valid date/)).toBeVisible();
  await page.getByLabel("Due date", { exact: true }).fill("2032-02-29");
  await page.getByLabel("Save due date").click();
  await page.getByLabel("Task priority").click();
  await page.getByText("High", { exact: true }).last().click();
  await expect(page.getByLabel("Task priority")).toContainText("High");
  await page.reload();
  await expect(page.getByLabel("Due date", { exact: true })).toHaveValue("2032-02-29");
  await expect(page.getByLabel("Task description")).toHaveValue("Plan the route");
  await expect(page.getByRole("checkbox", { name: "Pack map" })).toBeChecked();
  await expect(page.getByLabel("Task priority")).toContainText("High");
});

for (const width of [1280, 390]) {
  test(`Today to Focus at ${width}px preserves playback controls`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    await createTask(page, "Plan lunch");
    await scheduleToday(page, "Plan lunch");
    await page.goto("/today");
    const row = page.getByLabel("Open details: Plan lunch");
    if (width === 390) await page.getByLabel("Playback actions for Plan lunch").click();
    else await row.hover();
    await page.getByLabel("Start Plan lunch", { exact: true }).click();
    await expect(page.getByLabel("Pause Plan lunch")).toBeVisible();
    await page.goto("/focus");
    await page.getByLabel("Pause current task").click();
    await page.getByLabel("Extend allocation by 5 minutes").click();
    await page.getByLabel("Change focus soundscape").click();
    await page.getByLabel(/^Rain soundscape/).click();
    await page.getByLabel("Dismiss soundscape chooser").click();
    await expect(page.getByLabel("Play current task")).toBeVisible();
  });
}

test("local profiles isolate saved data", async ({ page, browser, baseURL }) => {
  await createTask(page, "Private paper");
  const other = await browser.newPage({ baseURL });
  try {
    await other.goto("/tasks");
    await expect(other.getByLabel("Complete Welcome to Yatma")).toBeVisible();
    await expect(other.getByLabel("Complete Private paper")).toHaveCount(0);
  } finally {
    await other.close();
  }
  await page.reload();
  await expect(page.getByLabel("Complete Private paper")).toBeVisible();
});

test("priority board closes to a durable receipt and triage redirects", async ({ page }) => {
  await page.goto("/chat");
  await send(page, "/eisenhower");
  await page
    .getByLabel(/^Place .* in /)
    .first()
    .click();
  await page.getByText("Confirm changes").click();
  await expect(page.getByLabel("Message Cogsworth")).toBeVisible();
  await page.reload();
  await expect(page.getByText(/Eisenhower/).first()).toBeVisible();
  await expect(page.getByLabel("Cancel activity", { exact: true })).toHaveCount(0);
  await page.goto("/triage");
  await expect(page).toHaveURL(/\/today$/);
});

test("a missing development key leaves the saved message recoverable", async ({ page }) => {
  await page.goto("/chat");
  await send(page, "Keep this draft for later");
  await expect(page.getByText(/Message saved.*Save an OpenRouter API key/)).toBeVisible();
  await page.reload();
  await expect(page.getByText("Keep this draft for later", { exact: true })).toBeVisible();
  await send(page, "/search draft");
  await page.getByRole("link", { name: /Keep this draft for later/ }).click();
  await expect(page.getByLabel("Close search results")).toHaveCount(0);
  await expect(page.getByText("Keep this draft for later", { exact: true })).toBeVisible();
});

test("a new project stays isolated from sample tasks", async ({ page }) => {
  await page.goto("/projects");
  await page.getByLabel("New project", { exact: true }).click();
  await page.getByPlaceholder("Project title").fill("Autumn garden");
  await page.getByText("Create", { exact: true }).click();
  await page.getByRole("link", { name: "Autumn garden", exact: true }).click();
  await expect(page.getByLabel("Complete Welcome to Yatma")).toHaveCount(0);
  await page.getByRole("button", { name: /Add task$/ }).click();
  await page.getByLabel("New task title").fill("Plant rosemary");
  await page.getByLabel("Create task", { exact: true }).click();
  await expect(page.getByLabel("Open task: Plant rosemary")).toBeVisible();
  await page.goto("/tasks");
  await page.getByLabel("Open task: Plant rosemary").click();
  await expect(page.getByLabel("Open project: Autumn garden")).toBeVisible();
  await page.getByLabel("Open project: Autumn garden").click();
  await expect(page.getByRole("dialog", { name: "Task details" })).toHaveCount(0);
  await expect(page.getByRole("checkbox", { name: "Complete Plant rosemary" })).toBeVisible();
  await page.getByText("Handbook", { exact: true }).click();
  await expect(page.getByText("Handbook is empty.")).toBeVisible();
  await page.getByText("Context", { exact: true }).click();
  await expect(page.getByText("No brief yet.")).toBeVisible();
  await expect(page.getByText(/\[Autumn garden\]: Plant rosemary/)).toBeVisible();
  await page.getByText("Overview", { exact: true }).click();
  await page.getByText("Archive project", { exact: true }).click();
  await expect(page.getByText("Unarchive project", { exact: true })).toBeVisible();
  await page.goto("/projects");
  await expect(page.getByText("Sample project", { exact: true }).last()).toBeVisible();
  await expect(page.getByText("Autumn garden", { exact: true })).toHaveCount(0);
  await page.getByLabel("Showing active projects").click();
  await expect(page.getByText("Autumn garden", { exact: true }).last()).toBeVisible();
  await page.getByRole("link", { name: "Sample project", exact: true }).click();
  await expect(page.getByLabel("Complete Welcome to Yatma")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Complete Plant rosemary" })).toHaveCount(0);
});

test("duplicate task mentions insert the chosen committed ID", async ({ page }) => {
  await createTask(page, "Same name");
  await createTask(page, "Same name");
  await expect(page.getByLabel("Open task: Same name")).toHaveCount(2);
  await page.goto("/chat");
  const composer = page.getByLabel("Message Cogsworth");
  await composer.fill("@Same");
  const choices = page.getByRole("option", { name: /^Same name · Task/ });
  await expect(choices).toHaveCount(2);
  const label = await choices.last().getAttribute("aria-label");
  const id = label?.split(" · ").at(-1);
  expect(id).toMatch(/^t_/);
  await choices.last().click();
  await expect(composer).toHaveValue(`[Same name](task:${id}) `);
});

test("theme and skill changes survive reload", async ({ page }) => {
  await page.goto("/settings");
  await page.getByLabel("Dark appearance").click();
  await page.getByRole("tab", { name: "Skills" }).click();
  await page.getByText("New skill", { exact: true }).click();
  await page.getByPlaceholder("evenings").fill("Weekend");
  await page.getByPlaceholder("What it does and when to use it").fill("On Saturdays");
  await page.getByPlaceholder("Short instruction").fill("Start with a walk.");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText(/Use lowercase letters/)).toBeVisible();
  await page.getByPlaceholder("evenings").fill("weekend");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("weekend", { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole("tab", { name: "Appearance" }).click();
  await expect(page.getByLabel("Dark appearance")).toBeChecked();
  await page.getByRole("tab", { name: "Skills" }).click();
  await page.getByText("weekend", { exact: true }).click();
  await expect(page.getByPlaceholder("Short instruction")).toHaveValue("Start with a walk.");
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("weekend", { exact: true })).toHaveCount(0);
});

test("local credentials can be replaced and removed without entering the export", async ({
  page,
}) => {
  await page.goto("/settings?section=ai-chat");
  await expect(page.getByText("Refresh usage", { exact: true })).toHaveCount(0);
  await page.getByRole("tab", { name: "Account" }).click();
  await expect(page.getByText("Ping sync server", { exact: true })).toHaveCount(0);
  await page.getByRole("tab", { name: "AI chat" }).click();
  for (const key of ["fake-yatma-test-key-one", "fake-yatma-test-key-two"]) {
    await page.getByLabel("OpenRouter API key").fill(key);
    await page.getByText("Save API key", { exact: true }).click();
    await expect(page.getByText(/Key saved on this device/)).toBeVisible();
    await page.reload();
    await expect(page.getByText(/Using an OpenRouter key stored/)).toBeVisible();
  }
  await page.getByRole("tab", { name: "Account" }).click();
  const pending = page.waitForEvent("download");
  await page.getByText("Export task history", { exact: true }).click();
  const body = await readFile(await (await pending).path(), "utf8");
  expect(body).not.toContain("fake-yatma-test-key");
  await page.getByRole("tab", { name: "AI chat" }).click();
  await page.getByText("Remove personal key", { exact: true }).click();
  await expect(page.getByText("Personal key removed.")).toBeVisible();
  await page.reload();
  await expect(page.getByText(/Save an OpenRouter key on this device/)).toBeVisible();
});

test("daily activities persist separately and web reports reminder limits", async ({ page }) => {
  await page.goto("/today");
  await page.getByRole("button", { name: "Add an activity" }).click();
  await expect(page.getByText("Duration (min)", { exact: true })).toBeVisible();
  await page.getByLabel("Activity title").fill("Stretch gently");
  await page.getByLabel("Add activity", { exact: true }).click();
  await expect(page.getByLabel("Open details: Stretch gently")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Open details: Stretch gently")).toHaveCount(1);
  await page.goto("/routines");
  await page.getByLabel("Routine name").fill("My warmup");
  await page.getByLabel("Save routine").click();
  await page.getByLabel("My warmup", { exact: true }).click();
  await expect(page.getByLabel("Append selected routine")).toBeVisible();
  await page.getByLabel("Automatic breaks: On").click();
  await expect(page.getByLabel("Automatic breaks: Off")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Automatic breaks: Off")).toBeVisible();
  await page.getByLabel("Enable time reminders").click();
  await expect(page.getByText(/Time reminders are unavailable/)).toBeVisible();
  await page.goto("/tasks");
  await expect(page.getByLabel("Complete Welcome to Yatma")).toBeVisible();
  await expect(page.getByLabel("Open task: Stretch gently")).toHaveCount(0);
});

test("offline review leaves the draft and commitments untouched", async ({ page, context }) => {
  await page.goto("/chat");
  const draft = page.getByLabel("Message Cogsworth");
  await draft.fill("Resume this later");
  await context.setOffline(true);
  await page.getByLabel("Review inbox").click();
  await page.getByRole("button", { name: "Dismissed", exact: true }).click();
  await expect(page.getByText(/No items here/)).toBeVisible();
  await page.getByLabel("Review settings", { exact: true }).click();
  await expect(page.getByText(/Sign in and connect to manage review invitations/)).toBeVisible();
  await page.getByLabel("Close review", { exact: true }).click();
  await expect(draft).toHaveValue("Resume this later");
  await send(page, "/list");
  await expect(page).toHaveURL(/\/today$/);
  await page.getByRole("link", { name: "Cogsworth", exact: true }).click();
  await expect(draft).toHaveValue("");
  await expect(page.getByLabel("Current activity")).toHaveCount(0);
});

for (const method of ["importance", "rank", "cards"]) {
  test(`place a task with /${method} on a compact screen`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await createTask(page, "Walk");
    await page.goto("/chat");
    await send(page, `/${method}`);
    if (method === "cards") {
      await page
        .getByLabel(/^More important: /)
        .first()
        .click();
    } else {
      if (method === "rank")
        await page
          .getByLabel(/^Move .* down$/)
          .first()
          .click();
      else await page.getByLabel("High", { exact: true }).click();
    }
    await page
      .getByText(/^(Confirm changes|Finish)$/)
      .last()
      .click();
    await expect(page.getByLabel("Message Cogsworth")).toBeVisible();
    await page.reload();
    await expect(
      page
        .getByText(method === "cards" ? /Card pick/ : method === "rank" ? /Rank/ : /Importance/)
        .first(),
    ).toBeVisible();
  });
}

test("deferring tomorrow keeps the task and its deadline", async ({ page }) => {
  await createTask(page, "Post letter");
  await page.getByLabel("Open task: Post letter").click();
  await page.getByLabel("Due date", { exact: true }).fill("2032-04-12");
  await page.getByLabel("Save due date").click();
  await expect(page.getByLabel("Save due date")).toBeEnabled();
  await page.keyboard.press("Escape");
  await scheduleToday(page, "Post letter");
  await page.goto("/today");
  await page.getByLabel("Open details: Post letter").hover();
  await page.getByLabel(/^Tomorrow: Post letter/).click();
  await expect(page.getByLabel("Open details: Post letter")).toHaveCount(0);
  await page.reload();
  await expect(page.getByText(/Post letter/)).toHaveCount(1);
  await page.goto("/tasks");
  await page.getByLabel("Open task: Post letter").click();
  await expect(page.getByLabel("Due date", { exact: true })).toHaveValue("2032-04-12");
});

test("loading the same opening twice preserves one copy and a manual reorder", async ({ page }) => {
  await page.goto("/routines");
  await page.getByLabel("Admin opening", { exact: true }).click();
  await page.getByLabel("Append selected routine").click();
  await page.goto("/today");
  const first = page.getByLabel("Open details: Mindfulness");
  await expect(first).toHaveCount(1);
  const handles = page.getByLabel(/^Reorder /);
  const second = await handles.nth(1).getAttribute("aria-label");
  expect(second).toBeTruthy();
  await handles.nth(1).dragTo(handles.first(), { targetPosition: { x: 8, y: 4 } });
  await expect(handles.first()).toHaveAttribute("aria-label", second!);
  await page.goto("/routines");
  await page.getByLabel("Append selected routine").click();
  await page.goto("/today");
  await expect(first).toHaveCount(1);
  await expect(handles.first()).toHaveAttribute("aria-label", second!);
});

test("disabling a method requires approval before starting", async ({ page }) => {
  await page.goto("/settings?section=prioritisation");
  await page.getByLabel("Allow Rank").click();
  await expect(page.getByLabel("Allow Rank")).not.toBeChecked();
  await page.goto("/chat");
  await send(page, "/rank");
  await expect(page.getByLabel("Cancel activity", { exact: true })).toHaveCount(0);
  await page.getByLabel("Approve Rank and start").click();
  await expect(page.getByLabel("Cancel activity", { exact: true })).toBeVisible();
});

test("one recovered Undo reverses all tool rounds and protects a later edit", async ({
  page,
  context,
}) => {
  await createTask(page, "Draft");
  await page.getByLabel("Open task: Draft").click();
  await expect(page.getByLabel("Task name")).toHaveValue("Draft");
  const taskId = new URL(page.url()).pathname.split("/").at(-1);
  expect(taskId).toMatch(/^t_/);
  await page.goto("/chat");
  let calls = 0;
  await page.route("**/_yatma/dev/openrouter/chat/completions", async (route) => {
    const round = ++calls;
    const message =
      round <= 2
        ? {
            role: "assistant",
            content: "",
            tool_calls: [
              {
                id: "call-" + round,
                type: "function",
                function: {
                  name: "apply_changes",
                  arguments: JSON.stringify({
                    reason: round === 1 ? "Initial edit" : "Second edit",
                    ops: [
                      {
                        op: "update_task",
                        taskId,
                        title: "Revised " + round,
                        notes: "Note " + round,
                      },
                    ],
                  }),
                },
              },
            ],
          }
        : { role: "assistant", content: "Finished both revisions." };
    await route.fulfill({ json: { choices: [{ message }] } });
  });
  await send(page, "Revise twice");
  await expect(page.getByText("Finished both revisions.", { exact: true })).toBeVisible();
  expect(calls).toBe(3);
  await page.goto("/tasks");
  await page.getByLabel("Open task: Revised 2").click();
  await expect(page.getByLabel("Task description")).toHaveValue("Note 2");
  await page.getByLabel("Task name").fill("Manual title");
  await page.getByLabel("Task name").blur();
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("Open task: Manual title")).toBeVisible();
  await page.goto("/chat");
  await page.reload();
  await expect(page.getByText("Initial edit", { exact: true })).toBeVisible();
  await expect(page.getByText("Second edit", { exact: true })).toBeVisible();
  await context.setOffline(true);
  await page.getByText("Undo", { exact: true }).click();
  await page.getByLabel("Reason for undo").fill("Keep my later title");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByText(/title kept/)).toBeVisible();
  await context.setOffline(false);
  await page.reload();
  await expect(page.getByText("Finished both revisions.", { exact: true })).toBeVisible();
  await expect(page.getByText("Undo", { exact: true })).toHaveCount(0);
  await page.goto("/tasks");
  await page.getByLabel("Open task: Manual title").click();
  await expect(page.getByLabel("Task description")).toHaveValue("");
});

test("local settings hide dictation even after opening an old link", async ({ page }) => {
  await page.goto("/settings?section=dictation");
  await expect(page.getByLabel("Assistant name")).toBeVisible();
  await expect(page.getByRole("tab", { name: "Dictation" })).toHaveCount(0);
  await expect(page.getByLabel("Auto-send after dictate")).toHaveCount(0);
  await page.reload();
  await expect(page.getByLabel("Assistant name")).toBeVisible();
  await expect(page.getByLabel("Auto-send after dictate")).toHaveCount(0);
});

test("a deleted task can be restored through the catalog after reload", async ({ page }) => {
  await createTask(page, "Restore me");
  await page.getByLabel("Open task: Restore me").click();
  await page.getByLabel("Delete task", { exact: true }).click();
  await expect(page.getByLabel("Open task: Restore me")).toHaveCount(0);
  await page.reload();
  await page.getByRole("button", { name: "Open tasks" }).click();
  await page.getByText("Deleted", { exact: true }).click();
  await page.getByLabel("Open task: Restore me").click();
  await page.getByText("Restore task", { exact: true }).click();
  await expect(page.getByText("Restore task", { exact: true })).toHaveCount(0);
  await page.goto("/tasks");
  await expect(page.getByLabel("Complete Restore me")).toHaveCount(1);
});

test("duplicate project mentions preserve the selected identity", async ({ page }) => {
  await page.goto("/projects");
  for (const count of [1, 2]) {
    await page.getByLabel("New project", { exact: true }).click();
    await page.getByPlaceholder("Project title").fill("Greenhouse");
    await page.getByText("Create", { exact: true }).click();
    await expect(page.getByRole("link", { name: "Greenhouse", exact: true })).toHaveCount(count);
  }
  await page.goto("/chat");
  const composer = page.getByLabel("Message Cogsworth");
  await composer.fill("@Greenhouse");
  const options = page.getByRole("option", { name: /^Greenhouse · Project/ });
  await expect(options).toHaveCount(2);
  const id = (await options.last().getAttribute("aria-label"))?.split(" · ").at(-1);
  expect(id).toMatch(/^p_/);
  await options.last().click();
  await expect(composer).toHaveValue(`[Greenhouse](project:${id}) `);
});

test("discarding a placement returns to an unchanged board", async ({ page }) => {
  await page.goto("/chat");
  await send(page, "/eisenhower");
  const place = page.getByLabel(/^Place .* in /).first();
  await place.click();
  await page.keyboard.press("Escape");
  await page.getByText("Discard changes").click();
  await expect(page.getByLabel("Message Cogsworth")).toBeVisible();
  await send(page, "/eisenhower");
  await expect(place).toBeVisible();
});

test(
  "compact task entry and long descriptions survive resizing",
  { tag: "@storyboard" },
  async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto("/tasks");
    const draft = page.getByLabel("New task title");
    const title = "Check the delivery date";
    const link = page.getByLabel("Open task: " + title);
    const notes = page.getByLabel("Task description");
    const value = "Confirm delivery\n".repeat(9) + "https://example.org/" + "a".repeat(70);
    await storyboard(page, "Task entry on a phone", async (click) => {
      await click(
        page.getByRole("button", { name: /Add task$/ }),
        "Add a task",
        "Title has its own line",
        draft,
      );
      await draft.fill(title);
      for (const width of [320, 360, 390, 539, 540, 320]) {
        await page.setViewportSize({ width, height: 568 });
        await expect(draft).toBeFocused();
        await expect(draft).toHaveValue(title);
        if (width < 540)
          await expect
            .poll(async () => (await draft.boundingBox())!.width)
            .toBeGreaterThan(width - 60);
      }
      await click(
        page.getByLabel("Create task", { exact: true }),
        "Create task",
        "The saved title appears above the actions",
        link,
      );
      await draft.fill("Call the courier");
      await draft.press("Enter");
      await expect(page.getByLabel("Open task: Call the courier")).toBeVisible();
      await draft.fill("Discard this");
      await page.getByLabel("Cancel new task").click();
      await click(link, "Open task", "Description precedes the cover", notes);
      await notes.fill(value);
      await expect.poll(async () => (await notes.boundingBox())!.height).toBeGreaterThan(190);
      await page.setViewportSize({ width: 390, height: 844 });
      await expect(notes).toBeFocused();
      await notes.press("End");
      await notes.press("!");
      await expect(notes).toHaveValue(value + "!");
      await click(
        page.getByLabel("Task name"),
        "Leave the description",
        "Long notes stay in the editor",
        notes,
        () => expect(page.getByText("Description saved", { exact: true })).toBeVisible(),
      );
      await page.getByRole("dialog").getByLabel("Close task details").click();
      await expect(page).toHaveURL(/\/tasks$/);
      await page.reload();
      await expect(page.getByLabel("Open task: Discard this")).toHaveCount(0);
      await click(link, "Reopen the task", "The final edit was saved", notes, () =>
        expect(notes).toHaveValue(value + "!"),
      );
    });
  },
);

test(
  "phone project cards and purpose retain long text",
  { tag: "@storyboard" },
  async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto("/projects");
    const title = "Community garden delivery and volunteer coordination";
    await page.getByLabel("New project", { exact: true }).click();
    await page.getByPlaceholder("Project title").fill(title);
    await page.getByText("Create", { exact: true }).click();
    const card = page.getByText(title, { exact: true });
    const edit = page.getByLabel("Edit project properties");
    const field = page.getByLabel("Project purpose");
    const value = "Coordinate volunteers\n".repeat(9) + "Final delivery";
    await storyboard(page, "Project details on a phone", async (click) => {
      await click(
        card,
        "Open the project",
        "Project navigation is available",
        page.getByText("Overview", { exact: true }),
      );
      await click(
        page.getByText("Overview", { exact: true }),
        "Open Overview",
        "Properties can be edited",
        edit,
      );
      await click(edit, "Edit properties", "Purpose has its own multiline field", field);
      await field.fill(value);
      await expect.poll(async () => (await field.boundingBox())!.height).toBeGreaterThan(190);
      await page.setViewportSize({ width: 390, height: 844 });
      await expect(field).toBeFocused();
      await field.press("End");
      await field.press("!");
      await click(
        page.getByLabel("Save project properties"),
        "Save properties",
        "The final line appears in Overview",
        page.getByText(/Final delivery!/),
        () => expect(field).toHaveCount(0),
      );
      await page.reload();
      await click(edit, "Reopen properties", "All ten lines were saved", field, () =>
        expect(field).toHaveValue(value + "!"),
      );
    });
  },
);

test("phone task details wrap long names and defer optional cover controls", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  const title = "Book the car service before the school holidays";
  await createTask(page, title);
  await page.getByLabel("Open task: " + title).click();
  const name = page.getByLabel("Task name", { exact: true });
  await name.focus();
  await expect(name).toHaveValue(title);
  await expect.poll(() => name.evaluate((el) => el.clientHeight)).toBeGreaterThan(55);
  expect(await name.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
  await expect(page.getByText("Set a follow-up", { exact: true })).toBeVisible();
  const image = page.getByLabel("Task image URL");
  await expect(image).toHaveCount(0);
  await page.getByRole("button", { name: "Cover options" }).click();
  await expect(image).toBeVisible();
  await expect(page.getByText("Upload image", { exact: true })).toHaveCount(0);
});

test("chat shows progress and confirms a task added to Today", { tag: "@storyboard" }, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.setFixedTime(new Date(2026, 11, 16, 12));
  await createTask(page, "Patch the bike tyre");
  await page.getByLabel("Open task: Patch the bike tyre").click();
  await expect(page).toHaveURL(/\/task\/t_/);
  const taskId = new URL(page.url()).pathname.split("/").at(-1);
  let calls = 0;
  let releaseRequest!: () => void;
  const requestGate = new Promise<void>((resolve) => { releaseRequest = resolve; });
  let releaseReply!: () => void;
  const replyGate = new Promise<void>((resolve) => { releaseReply = resolve; });
  await page.route("**/_yatma/dev/openrouter/chat/completions", async (route) => {
    const call = ++calls;
    await (call === 1 ? requestGate : replyGate);
    await route.fulfill({ json: { choices: [{ message: call === 1 ? {
      role: "assistant",
      content: "",
      tool_calls: [{
        id: "schedule",
        type: "function",
        function: {
          name: "apply_changes",
          arguments: JSON.stringify({
            reason: "Requested",
            ops: [{ op: "update_task", taskId, scheduledDate: "2026-12-16" }],
          }),
        },
      }],
    } : { role: "assistant", content: "It’s on your list." } }] } });
  });
  await page.goto("/chat");
  await page.getByLabel("Message Cogsworth").fill("Put the bike repair on Today");
  const progress = page.getByRole("status", { name: "Thinking" });
  const receipt = page.getByRole("link", { name: /Added to Today · Patch the bike tyre/ });
  await storyboard(page, "Schedule a task from Conversation", async (click) => {
    await click(page.getByLabel("Send", { exact: true }), "Send the request", "Chat shows a pending reply", progress);
    await expect(progress).toHaveText("💬");
    releaseRequest();
    const applying = page.getByRole("status", { name: "Applying changes" });
    await expect(applying).toBeVisible();
    await expect(applying).toHaveText("✏️");
    await expect(receipt).toBeVisible();
    releaseReply();
    await expect(page.getByText("It’s on your list.", { exact: true })).toBeVisible();
    await expect(page.getByRole("status", { name: "Applying changes" })).toHaveCount(0);
    await expect(page.getByText("Undo", { exact: true })).toBeVisible();
    await expect(page.getByText(/1 task ·/)).toBeVisible();
    await click(
      page.getByLabel("Open Today", { exact: true }),
      "Open Today",
      "The scheduled task is on the stack",
      page.getByLabel("Open details: Patch the bike tyre"),
      async () => await expect(page.getByLabel("Playback actions for Patch the bike tyre")).toBeVisible(),
    );
    const menu = page.getByLabel("Playback actions for Patch the bike tyre");
    const minus = page.getByLabel("Remove Patch the bike tyre from today");
    const tick = page.getByRole("checkbox", { name: "Complete Patch the bike tyre" });
    const cover = page.getByText("PT", { exact: true }).locator("..");
    const taskDetails = page.getByLabel("Open details: Patch the bike tyre");
    const handle = page.getByLabel("Reorder Patch the bike tyre", { exact: true });
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await expect.poll(async () => {
        const [menuBox, minusBox, tickBox, coverBox, handleBox, detailsBox] = await Promise.all(
          [menu, minus, tick, cover, handle, taskDetails].map((item) => item.boundingBox()),
        );
        if (!menuBox || !minusBox || !tickBox || !coverBox || !handleBox || !detailsBox) return false;
        return (
          Math.abs(menuBox.y - minusBox.y) <= 2 &&
          menuBox.x + menuBox.width <= minusBox.x + 1 &&
          Math.abs(coverBox.y - minusBox.y) <= 2 &&
          Math.abs(coverBox.y - detailsBox.y) <= 2 &&
          Math.abs(coverBox.width - minusBox.width) <= 1 &&
          Math.abs(coverBox.height - minusBox.height) <= 1 &&
          coverBox.x + coverBox.width <= detailsBox.x &&
          Math.abs(handleBox.x - coverBox.x) <= 2 &&
          handleBox.y >= coverBox.y + coverBox.height &&
          tickBox.y >= minusBox.y + minusBox.height &&
          Math.abs(tickBox.x + tickBox.width - (minusBox.x + minusBox.width)) <= 4
        );
      }).toBe(true);
    }
    const play = page.getByLabel("Start Patch the bike tyre", { exact: true });
    await click(
      menu,
      "Open playback actions at the top of the card",
      "Playback controls are available",
      play,
      async () => await expect(play.locator("..")).toHaveCSS("opacity", "1"),
    );
    await page.goto("/chat");
    await receipt.click();
    await expect(page.getByLabel("Task name")).toHaveValue("Patch the bike tyre");
    await page.goto("/chat");
    await page.getByText("Undo", { exact: true }).click();
    await page.getByLabel("Reason for undo").fill("Work on this another day");
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(receipt).toHaveCount(0);
    await page.getByLabel("Open Today", { exact: true }).click();
    await expect(page.getByLabel("Open details: Patch the bike tyre")).toHaveCount(0);
  });
});
