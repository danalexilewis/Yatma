import { expect, test, type Locator } from "@playwright/test";
import { storyboard } from "./storyboard";
import { addAdminOpening, scheduleToday } from "./task-rows";

async function expectFramedField(field: Locator, radius: number) {
  await expect(field).toBeFocused();
  await expect(field).toHaveCSS("outline-style", "none");
  const frame = field.locator("..");
  await expect(frame).toHaveCSS("border-radius", `${radius}px`);
  await expect(frame).toHaveCSS("outline-style", "solid");
}

async function expectHomeRow(nav: Locator) {
  const home = nav.getByRole("link", { name: "Home", exact: true });
  await expect(home).toHaveCSS("flex-direction", "row");
  await expect(home).toHaveCSS("height", "48px");
  const mark = (await home.locator(":scope > :first-child").boundingBox())!;
  const title = (await home.getByText("Yatma", { exact: true }).boundingBox())!;
  expect(mark.x + mark.width).toBeLessThan(title.x);
  expect(mark.y + mark.height / 2).toBeCloseTo(title.y + title.height / 2, 0);
}

test(
  "page entry keeps focus on the title or the rounded field",
  { tag: "@storyboard" },
  async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 820 });
    await page.goto("/today");
    const today = page.getByRole("heading", { name: "Today", exact: true });
    const nav = page.getByRole("navigation");
    const link = (name: string) => nav.getByRole("link", { name, exact: true });
    const search = page.getByRole("textbox", { name: "Search tasks" });
    const composer = page.getByLabel("Message Cogsworth");
    await expect(today).toBeFocused();
    await expect(today).toHaveCSS("outline-style", "none");

    await expectHomeRow(nav);
    await storyboard(page, "Focus across the workspace", async (click) => {
      await click(
        link("Tasks"),
        "Open Tasks",
        "Search is ready to type",
        search.locator("../.."),
        () => expectFramedField(search, 10),
      );
      await click(
        link("Cogsworth"),
        "Open Cogsworth",
        "One ring surrounds the message field",
        composer.locator("../.."),
        () => expectFramedField(composer, 16),
      );
      await click(
        link("Home"),
        "Click the Yatma logo",
        "Today opens without a title outline",
        today.locator("../.."),
        async () => {
          await expect(today).toBeFocused();
          await expect(today).toHaveCSS("outline-style", "none");
        },
      );
    });
  },
);

test("clicking a checkbox dismisses its tooltip until keyboard focus returns", async ({ page }) => {
  await page.clock.install();
  await page.goto("/tasks");
  await page.getByRole("button", { name: "Select", exact: true }).click();
  const select = page.getByRole("checkbox", { name: "Select Welcome to Yatma" });
  const mark = select.locator('[data-focus="mark"]');
  const tooltip = page.getByRole("tooltip");
  await select.hover();
  await expect(tooltip).toHaveText("Select Welcome to Yatma");
  await select.click();
  await expect(select).toBeChecked();
  await page.clock.fastForward(250);
  await expect(tooltip).toHaveCount(0);
  await expect(mark).toHaveCSS("outline-style", "none");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(select).toBeFocused();
  await expect(mark).toHaveCSS("outline-style", "solid");
  await expect(tooltip).toHaveText("Select Welcome to Yatma");
});

test("Tab follows the visible task controls and Escape returns to the title", async ({ page }) => {
  await page.goto("/tasks");
  const search = page.getByRole("textbox", { name: "Search tasks" });
  await expectFramedField(search, 10);
  await page.keyboard.press("Tab");
  await expect(search.locator("..")).toHaveCSS("outline-style", "none");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Sort: Priority" })).toBeFocused();
  for (const [name, radius] of [["Complete Welcome to Yatma", "999px"]] as const) {
    await page.keyboard.press("Tab");
    const check = page.getByRole("checkbox", { name });
    await expect(check).toBeFocused();
    await expect(check).toHaveCSS("outline-style", "none");
    const mark = check.locator('[data-focus="mark"]');
    await expect(mark).toHaveCSS("border-radius", radius);
    await expect(mark).toHaveCSS("outline-style", "solid");
  }
  await page.keyboard.press("Tab");
  const link = page.getByRole("link", { name: "Open task: Welcome to Yatma" });
  const title = link.getByText("Welcome to Yatma", { exact: true });
  await expect(link).toBeFocused();
  await expect(title).toHaveCSS("outline-style", "solid");
  expect((await title.boundingBox())!.width).toBeLessThan((await link.boundingBox())!.width);
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Task details" });
  await expect(dialog.getByLabel("Close task details")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(dialog.getByLabel("Task name")).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Shift+Tab");
  await expect(dialog.getByLabel("Close task details")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(link).toBeFocused();
  await expect(title).toHaveCSS("outline-style", "solid");
});

test("modal keyboard focus wraps inside the visible panel", async ({ page }) => {
  await page.goto("/today");
  const open = page.getByLabel("Remove Mindfulness from today");
  await expect(page.getByRole("heading", { name: "Today", exact: true })).toBeFocused();
  await addAdminOpening(page);
  await open.press("Enter");
  const remove = page.getByRole("button", { name: "Remove activity", exact: true });
  const keep = page.getByRole("button", { name: "Keep in Today" });
  await expect(keep).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(remove).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(keep).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(open).toBeFocused();
});

test("editing review minutes keeps the error visible and returns to Edit", async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 15, 10));
  await page.goto("/today");
  await page.getByRole("button", { name: "Review today's tasks" }).click();
  const edit = page.getByLabel("Edit available minutes");
  await edit.press("Enter");
  const field = page.getByLabel("available minutes", { exact: true });
  await expectFramedField(field, 10);
  const frame = field.locator("..");
  const normal = await frame.evaluate((node) => getComputedStyle(node).outlineColor);
  await field.fill("0");
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await expect(frame).not.toHaveCSS("outline-color", normal);
  await field.fill("120");
  await expect(frame).toHaveCSS("outline-color", normal);
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Save available minutes")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(edit).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(field).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Cancel editing available minutes")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(edit).toBeFocused();
});

test.describe("touch navigation", () => {
  test.use({
    hasTouch: true,
    viewport: { width: 390, height: 844 },
    colorScheme: "dark",
    reducedMotion: "reduce",
  });

  test("task search waits for a tap and uses the compact field frame", async ({ page }) => {
    await page.goto("/tasks");
    const heading = page.getByRole("heading", { name: "Tasks", exact: true });
    await expect(heading).toBeFocused();
    await expect(heading).toHaveCSS("outline-style", "none");
    await page.getByRole("button", { name: "Search tasks" }).tap();
    const search = page.getByRole("textbox", { name: "Search tasks" });
    await expectFramedField(search, 10);
    await expect(search.locator("..")).toHaveCSS("transition-duration", "0s");
    await page.getByRole("button", { name: "Close search" }).tap();
    await expect(page.getByRole("tooltip")).toHaveCount(0);
  });
});

test("Quick switch has a moving indicator and a reversible keyboard loop", async ({ page }) => {
  await page.goto("/chat");
  const composer = page.getByLabel("Message Cogsworth");
  await expect(composer).toBeFocused();
  await page.keyboard.press("Control+k");
  const search = page.getByRole("combobox", { name: "Search pages, projects and tasks" });
  await expect(search).toBeFocused();
  const active = page.getByRole("option", { selected: true });
  await expect(active).toContainText("Today");
  await page.keyboard.press("ArrowDown");
  await expect(active).toContainText("Cogsworth");
  await page.keyboard.press("ArrowDown");
  await expect(active).toContainText("Tasks");
  await expect(active).toHaveCSS("outline-style", "solid");
  await expect(search).toHaveAttribute("aria-activedescendant", "workspace-result-2");
  await page.keyboard.press("Tab");
  await expect(active).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(active).toContainText("Routines");
  await expect(active).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Dismiss quick switch")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(search).toBeFocused();
  await search.fill("zzz nonexistent");
  await expect(search).not.toHaveAttribute("aria-activedescendant");
  await page.keyboard.press("Shift+Tab");
  await expect(page.getByLabel("Dismiss quick switch")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(composer).toBeFocused();
  await page.keyboard.press("Meta+k");
  await search.fill("Tasks");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("textbox", { name: "Search tasks" })).toBeFocused();
});

test("navigation enters the selected screen and skips inactive tabs", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation");
  await nav.getByRole("link", { name: "Tasks", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Search tasks" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Filter", exact: true })).toBeFocused();
  await expect(page.getByRole("button", { name: "Filter", exact: true })).toHaveCSS(
    "outline-width",
    "2px",
  );
  await nav.getByRole("link", { name: "Today" }).click();
  await expect(page.getByRole("heading", { name: "Today", exact: true })).toBeFocused();
  const addTask = page.getByRole("button", { name: "Add task", exact: true });
  await expect(addTask).toBeEnabled();
  await page.keyboard.press("Tab");
  await expect(addTask).toBeFocused();
  await nav.getByRole("link", { name: "Settings" }).click();
  await expect(
    page.locator('[data-workspace-title="true"]').filter({ hasText: /^Settings$/ }),
  ).toBeFocused();
  await nav.getByRole("link", { name: "Settings" }).focus();
  const appearance = page.getByRole("tab", { name: "Appearance", selected: true });
  await expect(appearance).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(appearance).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Assistant name")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Pine accent")).toBeFocused();
  await nav.getByRole("link", { name: "Cogsworth" }).click();
  const composer = page.getByLabel("Message Cogsworth");
  await expect(composer).toBeFocused();
  await composer.fill("A draft");
  const mic = page.getByRole("button", { name: "Dictate", exact: true });
  await expect(mic).toHaveCount(0);
  const send = page.getByRole("button", { name: "Send", exact: true });
  await expect(send).toBeEnabled();
  await page.keyboard.press("Tab");
  await expect(send).toBeFocused();
  await expect(send).toHaveCSS("outline-style", "solid");
  await expect(composer.locator("..")).toHaveCSS("outline-style", "none");
  await nav.getByLabel("Collapse desktop menu").click();
  const home = nav.getByRole("link", { name: "Home", exact: true });
  await expect(home).toHaveCSS("width", "48px");
  await expect(home.getByText("Yatma")).toHaveCount(0);
  await page.keyboard.press("Shift+Tab");
  await expect(home).toBeFocused();
  await expect(home).toHaveCSS("outline-style", "solid");
});

test("a drawer opens at the current page and returns focus on Escape", async ({ page }) => {
  await page.setViewportSize({ width: 834, height: 1194 });
  await page.goto("/today");
  const trigger = page.getByLabel("Open workspace navigation");
  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("link", { name: "Today", exact: true })).toBeFocused();
  await expectHomeRow(page.getByRole("navigation"));
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("link", { name: "Today", exact: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Cogsworth", exact: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("textbox", { name: "Search tasks" })).toBeFocused();
});

test("settings groups are one Tab stop each", async ({ page }) => {
  await page.goto("/settings");
  await expect(
    page.locator('[data-workspace-title="true"]').filter({ hasText: /^Settings$/ }),
  ).toBeFocused();
  const appearance = page.getByRole("tab", { name: "Appearance", selected: true });
  await expect(appearance).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(appearance).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Assistant name")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Pine accent")).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByLabel("Ocean accent")).toBeFocused();
  await expect(page.getByRole("radio", { name: "Ocean accent", checked: true })).toBeFocused();
  await page.keyboard.press("Tab");
  const match = page.getByRole("radio", { name: "Match accent", checked: true });
  await expect(match).toBeFocused();
  await expect(match.locator('[data-focus="mark"]')).toHaveCSS("outline-style", "solid");
  await expect(match).toHaveCSS("outline-style", "none");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("radio", { name: "Neutral surfaces", checked: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("radio", { name: /appearance$/, checked: true })).toBeFocused();
});

test("settings apply matching and independent palettes to workspace chrome", async ({ page }) => {
  await page.goto("/settings");
  const sidebar = page.getByRole("navigation", { name: "Workspace navigation" });
  await page.getByRole("radio", { name: "Light appearance" }).click();
  const originalChrome = await sidebar.evaluate(
    (element) => getComputedStyle(element).backgroundColor,
  );
  await page.getByRole("radio", { name: "Ocean accent" }).click();
  await expect(sidebar).not.toHaveCSS("background-color", originalChrome);

  await page.getByRole("radio", { name: "Rose surfaces" }).click();
  const roseChrome = await sidebar.evaluate((element) => getComputedStyle(element).backgroundColor);
  await page.getByRole("radio", { name: "Teal accent" }).click();
  await expect(sidebar).toHaveCSS("background-color", roseChrome);

  await page.reload();
  await expect(page.getByRole("radio", { name: "Teal accent", checked: true })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Rose surfaces", checked: true })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Light appearance", checked: true })).toBeVisible();
  await expect(sidebar).toHaveCSS("background-color", roseChrome);
});

test("opening task details through Quick switch returns to the original field", async ({
  page,
}) => {
  await page.goto("/tasks");
  const field = page.getByRole("textbox", { name: "Search tasks" });
  await expect(field).toBeFocused();
  await page.keyboard.press("Control+k");
  await page.getByLabel("Search pages, projects and tasks").fill("Welcome to Yatma");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("option", { selected: true })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("dialog", { name: "Task details" }).getByLabel("Close task details"),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(field).toBeFocused();
});

test("command suggestions release Tab after completion and allow reverse navigation", async ({
  page,
}) => {
  await page.goto("/chat");
  const composer = page.getByLabel("Message Cogsworth");
  await composer.fill("/");
  const active = page.getByRole("option", { selected: true });
  await expect(active).toContainText("/list");
  await expect(active).toHaveCSS("border-radius", "16px");
  await expect(active).toHaveCSS("outline-offset", "-2px");
  await page.keyboard.press("ArrowDown");
  await expect(active).toContainText("/search");
  await page.keyboard.press("Escape");
  await expect(active).toHaveCount(0);
  await composer.fill("/li");
  await page.keyboard.press("Tab");
  await expect(composer).toHaveValue("/list");
  const send = page.getByLabel("Send", { exact: true });
  await expect(send).toBeEnabled();
  await page.keyboard.press("Tab");
  await expect(send).toBeFocused();
  await composer.fill("/se");
  await page.keyboard.press("Shift+Tab");
  await expect(composer).not.toBeFocused();
  await expect(composer).toHaveValue("/se");
});

test("opening Today from Conversation returns focus to the task after dismissal", async ({
  page,
}) => {
  await page.goto("/tasks");
  await scheduleToday(page, "Welcome to Yatma");
  await page.goto("/chat");
  await expect(page.getByLabel("Message Cogsworth")).toBeFocused();
  await expect(page.getByLabel(/^Updates from Cogsworth for /)).toHaveCount(0);
  await page.keyboard.press("Shift+Tab");
  await expect(page.getByLabel("Review inbox")).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  const today = page.getByRole("link", { name: "Open Today", exact: true });
  await expect(today).toBeFocused();
  await page.keyboard.press("Enter");
  const row = page.getByRole("link", { name: "Open details: Welcome to Yatma", exact: true });
  await expect(page.getByRole("heading", { name: "Today", exact: true })).toBeFocused();
  await row.press("Enter");
  await expect(
    page.getByRole("dialog", { name: "Task details" }).getByLabel("Close task details"),
  ).toBeFocused();
  await expect(page.getByLabel("Task name")).toHaveValue("Welcome to Yatma");
  await page.keyboard.press("Escape");
  await expect(row).toBeFocused();
});

test(
  "empty skill fields have visible frames before focus in both themes",
  { tag: "@storyboard" },
  async ({ page }, info) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/settings?section=skills");
    await storyboard(page, "Recognise editable fields", async (click) => {
      await click(
        page.getByText("New skill", { exact: true }),
        "Add a skill",
        "All three editors have visible edges",
        page.getByPlaceholder("What it does and when to use it"),
      );
    });
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      const fields = page.getByRole("textbox");
      await expect(fields).toHaveCount(3);
      for (const field of await fields.all()) {
        for (const side of ["top", "right", "bottom", "left"]) {
          await expect(field).toHaveCSS(`border-${side}-style`, "solid");
          await expect(field).toHaveCSS(`border-${side}-width`, "1px");
        }
        await expect(field).toHaveCSS("border-radius", "10px");
        await expect(field).toHaveCSS(
          "border-top-color",
          colorScheme === "light" ? "rgb(129, 136, 148)" : "rgb(130, 139, 153)",
        );
      }
      await page.screenshot({
        path: info.outputPath(colorScheme + "-fields.png"),
        animations: "disabled",
      });
    }
  },
);

test(
  "appearance palettes share columns across panel widths",
  { tag: "@storyboard" },
  async ({ page }, info) => {
    await page.goto("/settings");
    const accents = page.getByRole("radiogroup", { name: "Accent", exact: true });
    const surfaces = page.getByRole("radiogroup", { name: "Surfaces", exact: true });
    const positions = (group: Locator) =>
      group
        .getByRole("radio")
        .evaluateAll((nodes) =>
          nodes.slice(-8).map((node) => Math.round(node.getBoundingClientRect().x)),
        );
    for (const width of [1280, 1000, 769, 744, 390, 320]) {
      await page.setViewportSize({ width, height: 940 });
      await expect(surfaces).toBeVisible();
      await expect
        .poll(async () => {
          const xs = await positions(accents);
          return (
            xs.length === 8 &&
            [4, 8].includes(new Set(xs).size) &&
            xs.join() === (await positions(surfaces)).join()
          );
        })
        .toBe(true);
      await page.screenshot({ path: info.outputPath("palette-" + width + ".png") });
    }
    await storyboard(page, "Choose independent colours", async (click) => {
      await click(
        page.getByLabel("Ocean accent", { exact: true }),
        "Choose Ocean",
        "Ocean is the active accent",
        accents,
        async () => {
          await expect(page.getByLabel("Ocean accent", { exact: true })).toBeChecked();
        },
      );
      await click(
        page.getByLabel("Rose surfaces", { exact: true }),
        "Choose Rose",
        "The surface palette changes independently",
        surfaces,
        async () => {
          await expect(page.getByLabel("Rose surfaces", { exact: true })).toBeChecked();
        },
      );
    });
  },
);
