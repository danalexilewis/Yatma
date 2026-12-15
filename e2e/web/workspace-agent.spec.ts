import { expect, test } from "@playwright/test";

test("one chat request sets up a project, task and contact reminder with offline Undo", async ({
  page,
  context,
}) => {
  let round = 0;
  await page.route("**/_yatma/dev/openrouter/chat/completions", async (route) => {
    const { tools, messages } = route.request().postDataJSON();
    expect(tools.map((tool: { function: { name: string } }) => tool.function.name)).toEqual(
      expect.arrayContaining([
        "list_projects",
        "list_contacts",
        "list_expectations",
        "apply_changes",
      ]),
    );
    const args = {
      reason: "Set up the garden",
      ops: [
        { op: "create_project", title: "Garden", ref: "$garden" },
        { op: "create_contact", name: "Sam Green", ref: "$sam" },
        { op: "create_task", title: "Measure the fence", projectId: "$garden" },
        {
          op: "create_expectation",
          contactId: "$sam",
          projectId: "$garden",
          text: "Fence quote",
          dueDate: "2020-01-01",
          reminderTime: "14:30",
        },
      ],
    };
    if (round === 1)
      expect(JSON.parse(messages.at(-1).content)).toMatchObject({ ok: true, eventCount: 5 });
    const message =
      round++ === 0
        ? {
            role: "assistant",
            content: "",
            tool_calls: [
              {
                id: "setup",
                type: "function",
                function: { name: "apply_changes", arguments: JSON.stringify(args) },
              },
            ],
          }
        : { role: "assistant", content: "Garden is ready." };
    await route.fulfill({ json: { choices: [{ message }] } });
  });
  await page.goto("/chat");
  await page
    .getByLabel("Message Cogsworth")
    .fill("Set up Garden, measure the fence and remind me about Sam Green's quote.");
  await page.getByLabel("Send", { exact: true }).click();
  await expect(page.getByText("Garden is ready.", { exact: true })).toBeVisible();
  await expect(
    page.getByText("Sam Green · Waiting for Fence quote · 2020-01-01 14:30", { exact: true }),
  ).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("workspace-setup.png") });
  await page.goto("/tasks");
  await expect(page.getByLabel("Open task: Measure the fence")).toBeVisible();
  await expect(page.getByLabel("Open task: Fence quote")).toHaveCount(0);
  await page.goto("/");
  await page.getByRole("link", { name: "Waiting for · 1 due" }).click();
  await page.getByText("Fence quote", { exact: true }).click();
  await expect(page.getByRole("button", { name: "Mark received" })).toBeVisible();
  await page.goto("/chat");
  await page.reload();
  await expect(page.getByText("Undo", { exact: true })).toBeVisible();
  await context.setOffline(true);
  await page.getByText("Undo", { exact: true }).click();
  await page.getByLabel("Reason for undo").fill("Revert setup");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByText("Undo", { exact: true })).toHaveCount(0);
  await context.setOffline(false);
  await page.goto("/contacts");
  await expect(page.getByText("New contact", { exact: true })).toBeVisible();
  await expect(page.getByText("Sam Green", { exact: true })).toHaveCount(0);
  await page.goto("/projects");
  await expect(page.getByLabel("New project", { exact: true })).toBeVisible();
  await expect(page.getByText("Garden", { exact: true })).toHaveCount(0);
  await page.goto("/tasks");
  await expect(page.getByLabel("Open task: Welcome to Yatma")).toBeVisible();
  await expect(page.getByLabel("Open task: Measure the fence")).toHaveCount(0);
});
