import { expect, test, type Page } from "@playwright/test";

import { storyboard } from "./storyboard";

test.use({ timezoneId: "Pacific/Auckland" });

async function mockConsent(page: Page) {
  await page.addInitScript(() => {
    let cancelled = sessionStorage.getItem("cancelled") === "yes";
    Object.assign(window, {
      google: {
        accounts: {
          oauth2: {
            initTokenClient({
              error_callback,
              callback,
              scope,
            }: {
              error_callback: () => void;
              callback: (grant: unknown) => void;
              scope: string;
            }) {
              return {
                requestAccessToken() {
                  if (!cancelled) {
                    sessionStorage.setItem("cancelled", "yes");
                    cancelled = true;
                    return error_callback();
                  }
                  callback({ access_token: "fake-grant", scope, expires_in: 3600 });
                },
              };
            },
          },
        },
      },
    });
  });
  await page.route("https://www.googleapis.com/oauth2/v3/userinfo", (route) =>
    route.fulfill({ json: { email: "owner@example.net", email_verified: true } }),
  );
}

for (const colorScheme of ["light", "dark"] as const) {
  for (const width of [390, 1280]) {
    test(`Gmail Settings recovers after cancellation at ${width} in ${colorScheme}`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme });
      await page.setViewportSize({ width, height: 844 });
      await mockConsent(page);
      await page.goto("/settings?section=gmail");
      const connect = page.getByRole("button", { name: "Sign in with Google", exact: true });
      await connect.click();
      const alert = page.getByRole("alert").filter({ hasText: /sign-in cancelled/ });
      await expect(alert).toBeVisible();
      const contrast = await alert.evaluate((element) => {
        function luminance(rgb: string) {
          const [r, g, b] = rgb
            .match(/\d+/g)!
            .map(Number)
            .map((value) => {
              const v = value / 255;
              return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
            });
          return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
        }
        let parent = element;
        while (
          getComputedStyle(parent).backgroundColor === "rgba(0, 0, 0, 0)" &&
          parent.parentElement
        )
          parent = parent.parentElement;
        const fg = luminance(getComputedStyle(element).color);
        const bg = luminance(getComputedStyle(parent).backgroundColor);
        return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
      });
      expect(contrast).toBeGreaterThanOrEqual(4.5);
      await connect.click();
      await expect(page.getByLabel("Disconnect Gmail")).toBeVisible();
      await expect(alert).toHaveCount(0);
    });
  }
}

test(
  "Google sign-in brings only matching mail into project context, without creating work",
  { tag: "@storyboard" },
  async ({ page }) => {
    const date = "2026-12-14T18:58:00.000Z";
    await page.clock.install({ time: new Date(date) });
    await page.setViewportSize({ width: 390, height: 844 });
    await mockConsent(page);
    const queries: string[] = [];
    const fetched: string[] = [];
    const messages = [
      { id: "a1", sender: "sam@example.com", subject: "Plant delivery", date },
      { id: "a2", sender: "sales@nursery.co.nz", subject: "Compost", date },
      { id: "a3", sender: "store@example.org", subject: "RE: Garden gate", date },
      { id: "a4", sender: "other@example.com", subject: "Unrelated reply", date },
    ];
    await page.route("https://gmailmcp.googleapis.com/mcp/v1self", async (route) => {
      const request = route.request();
      expect(request.headers().authorization).toBe("Bearer fake-grant");
      const { id, params } = request.postDataJSON();
      if (params.name === "search_threads") {
        queries.push(params.arguments.query);
        await route.fulfill({
          json: {
            jsonrpc: "2.0",
            id,
            result: { structuredContent: { threads: [{ id: "thread", messages }] } },
          },
        });
        return;
      }
      expect(params.name).toBe("get_message");
      const message = messages.find((row) => row.id === params.arguments.messageId)!;
      fetched.push(message.id);
      await route.fulfill({
        json: {
          jsonrpc: "2.0",
          id,
          result: {
            structuredContent: { ...message, plaintextBody: "Delivery note " + message.id },
          },
        },
      });
    });
    await page.goto("/projects");
    await page.getByLabel("New project", { exact: true }).click();
    await page.getByPlaceholder("Project title").fill("Garden");
    await page.getByText("Create", { exact: true }).click();
    await page.getByText("Garden", { exact: true }).click();
    await page.getByText("Context", { exact: true }).click();
    for (const [kind, value] of [
      ["Sender", "SAM@example.com"],
      ["Domain", "@nursery.co.nz"],
      ["Subject", "Garden gate"],
    ]) {
      if (kind !== "Sender") await page.getByText(kind, { exact: true }).click();
      await page.getByLabel(kind + " rule", { exact: true }).fill(value);
      await page.getByLabel("Add rule", { exact: true }).click();
      await expect(
        page.getByLabel("Remove rule " + value.toLowerCase().replace(/^@/, "")),
      ).toBeVisible();
    }
    await page.getByRole("button", { name: "Sign in with Google", exact: true }).click();
    await expect(page.getByRole("alert").filter({ hasText: /sign-in cancelled/ })).toBeVisible();
    await page.getByRole("button", { name: "Sign in with Google", exact: true }).click();
    const text = page.getByText(/Project email \(untrusted evidence/);
    for (const id of ["a1", "a2", "a3"]) await expect(text).toContainText("Delivery note " + id);
    await expect(text).not.toContainText("Unrelated reply");
    expect(queries).toHaveLength(1);
    expect(fetched).toEqual(["a1", "a2", "a3"]);
    messages.push({
      id: "a5",
      sender: "sales@nursery.co.nz",
      subject: "Morning delivery",
      date: "2026-12-14T19:00:00.000Z",
    });
    await page.clock.fastForward(3 * 60_000);
    await expect(text).toContainText("Morning delivery");
    expect(fetched).toEqual(["a1", "a2", "a3", "a5"]);
    await page.clock.fastForward(2 * 60_000);
    expect(queries).toHaveLength(2);
    await page.goto("/");
    await storyboard(page, "Follow a project email update", async (click) => {
      await click(
        page.getByRole("link", { name: /1 new update on Garden · Morning delivery/ }),
        "Open the project update",
        "The project shows the matching message",
        page.getByText("Morning delivery", { exact: true }).filter({ visible: true }),
      );
    });
    await expect(text).toContainText("Compost");
    await page.getByRole("button", { name: "Sign in with Google", exact: true }).click();
    await expect(page.getByText(/0 new · 4 saved/).filter({ visible: true })).toBeVisible();
    await page.getByRole("button", { name: "Check Gmail now" }).click();
    await expect.poll(() => queries.length).toEqual(4);
    expect(fetched).toHaveLength(4);
    await page.reload();
    await expect(text).toContainText("Plant delivery");
    const projectURL = page.url();
    await page
      .getByText("Plant delivery", { exact: true })
      .locator("..")
      .getByRole("link", { name: "Add sender to contacts" })
      .click();
    await expect(page.getByLabel("Email addresses (optional)")).toHaveValue("sam@example.com");
    await page.getByLabel("Name", { exact: true }).fill("Sam Green");
    await page.getByRole("button", { name: "Save contact" }).click();
    await expect(
      page.getByText("Delivery note a1", { exact: true }).filter({ visible: true }),
    ).toBeVisible();
    await expect(
      page.getByText("Delivery note a2", { exact: true }).filter({ visible: true }),
    ).toHaveCount(0);
    await page.goto(projectURL);
    await expect(page.getByRole("link", { name: "Sam Green" })).toBeVisible();
    await page.getByRole("button", { name: "Edit rules", exact: true }).click();
    await page.getByLabel("Remove rule sam@example.com").click();
    await expect(text).not.toContainText("Plant delivery");
    await expect(text).toContainText("Compost");
    messages.push({
      id: "a6",
      sender: "Sam Green <SAM@example.com>",
      subject: "Weekend plans",
      date: "2026-12-14T19:02:00.000Z",
    });
    await page.getByRole("button", { name: "Sign in with Google", exact: true }).click();
    await expect.poll(() => fetched.includes("a6")).toBe(true);
    await expect(text).not.toContainText("Weekend plans");
    await page.goto("/");
    await page.getByRole("link", { name: "Sam Green · Weekend plans" }).click();
    await expect(page.getByText("Delivery note a6", { exact: true })).toBeVisible();
    await expect(page.getByText("Delivery note a1", { exact: true })).toBeVisible();
    await page.goto(projectURL);
    await page.goto("/settings?section=gmail");
    await page.getByLabel("Disconnect Gmail").click();
    await expect(page.getByLabel("Disconnect Gmail")).toHaveCount(0);
    await page.goBack();
    await expect(page.getByText(/2 rules ·/)).toBeVisible();
    await expect(text).toHaveCount(0);
    await page.goto("/tasks");
    await expect(page.getByLabel("Open task: Welcome to Yatma")).toBeVisible();
    await expect(page.getByLabel("Open task: Plant delivery")).toHaveCount(0);
  },
);
