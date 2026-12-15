import { expect, test } from "@playwright/test";
import { storyboard } from "../../../e2e/web/storyboard";

test(
  "follow a task and check the AI data path",
  { tag: "@storyboard" },
  async ({ page, baseURL }) => {
    const external: string[] = [];
    await page.route("**/*", async (route) => {
      const url = route.request().url();
      if (new URL(url).origin === baseURL) return route.continue();
      external.push(url);
      await route.abort();
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const heading = (name: string) => page.getByRole("heading", { name, exact: true });
    await storyboard(page, "Find out what leaves the device", async (click) => {
      await click(
        page.getByRole("link", { name: /Walk through your first task/ }),
        "Start the walkthrough",
        "The guide opens",
        heading("Getting started"),
      );
      await click(
        page.getByRole("button", { name: "Open Search" }),
        "Search the handbook",
        "Search opens",
        page.getByRole("dialog"),
      );
      await page.getByRole("dialog").locator("input").fill("OpenRouter");
      await click(
        page.getByRole("dialog").getByText("AI and your own key", { exact: true }).first(),
        "Choose the AI guide",
        "The key setup guide opens",
        heading("AI and your own key"),
      );
      await click(
        page.getByRole("link", { name: "See the request path" }),
        "Trace a message",
        "The AI diagram appears",
        page.getByRole("img", { name: /^Yatma sends/ }),
      );
      await expect(page.locator(".diagram svg")).toHaveCount(2);
      for (const width of [320, 390, 1280]) {
        await page.setViewportSize({ width, height: 844 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
          width,
        );
      }
    });
    expect(external).toEqual([]);
  },
);

test("each handbook chapter and its internal links resolve", async ({ page, baseURL }) => {
  await page.goto("/");
  const chapters = await page
    .locator("#nd-sidebar a[href^='/']")
    .evaluateAll((links) => [...new Set(links.map((link) => (link as HTMLAnchorElement).href))]);
  expect(chapters).toHaveLength(9);
  const targets = new Map<string, string[]>();
  const links = new Set<string>();
  for (const chapter of chapters) {
    const response = await page.goto(chapter);
    expect(response?.ok(), chapter).toBe(true);
    await expect(page.locator("article h1")).toBeVisible();
    targets.set(
      chapter,
      await page.locator("[id]").evaluateAll((nodes) => nodes.map((node) => node.id)),
    );
    for (const href of await page
      .locator("article a")
      .evaluateAll((nodes) => nodes.map((node) => (node as HTMLAnchorElement).href))) {
      if (href.startsWith(baseURL!)) links.add(href);
    }
  }
  for (const link of links) {
    const [path, anchor] = link.split("#");
    expect(targets.has(path), link).toBe(true);
    if (anchor) expect(targets.get(path), link).toContain(anchor);
  }
});
