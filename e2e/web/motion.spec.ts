import { expect, test, type Locator } from "@playwright/test";
import { storyboard } from "./storyboard";

/** Observe rendered glyph changes without delaying the click or sampling unrelated screen transitions. */
async function watchMark(checkbox: Locator) {
  await checkbox.evaluate((target) => {
    const mark = target.firstElementChild!;
    const scales: number[] = [];
    function sample() {
      const matrix = new DOMMatrixReadOnly(getComputedStyle(mark).transform);
      scales.push(Math.hypot(matrix.a, matrix.b));
    }
    const observer = new MutationObserver(sample);
    observer.observe(mark, { attributes: true, attributeFilter: ["style"] });
    sample();
    Reflect.set(target, "readMark", (finish: boolean) => {
      sample();
      if (finish) observer.disconnect();
      return scales;
    });
  });
}

function samples(checkbox: Locator, finish = false) {
  return checkbox.evaluate(
    (target, stop) => Reflect.get(target, "readMark")(stop) as number[],
    finish,
  );
}

test(
  "phone task selection settles and responds to Reduce Motion",
  { tag: "@storyboard" },
  async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/today");
    const select = page.getByRole("checkbox", { name: "Select Welcome to Yatma", exact: true });
    const complete = page.getByRole("checkbox", { name: "Complete Welcome to Yatma", exact: true });
    const clear = page.getByRole("button", { name: "Clear selection" });
    const enter = page.getByRole("button", { name: "Select", exact: true });
    await expect(page.getByRole("heading", {name: "Today", exact:true})).toBeVisible();
    await storyboard(page, "Select a task without completing it", async (click) => {
      await click(
        page.getByRole("tab", { name: "Tasks", exact: true }),
        "Open Tasks",
        "Only completion circles are shown",
        enter,
        async () => { await expect(select).toHaveCount(0); },
      );
      await click(
        enter,
        "Enter selection mode",
        "Selection and completion are separate",
        select,
      );
      await watchMark(select);
      await click(
        select,
        "Select the square",
        "One task selected",
        page.getByText("1 selected", { exact: true }),
        async () => {
          await expect(select).toBeChecked();
          await expect(complete).not.toBeChecked();
          await page.mouse.move(10, 10);
          await expect.poll(async () => Math.min(...(await samples(select)))).toBeLessThan(0.98);
          await expect.poll(async () => (await samples(select)).at(-1)).toBe(1);
          expect(Math.max(...(await samples(select, true)))).toBeGreaterThan(1);
        },
      );
      await click(clear, "Clear selection", "The task stays open", complete, async () => {
        await expect(select).toHaveCount(0);
        await expect(complete).not.toBeChecked();
        await expect(clear).toBeHidden();
      });
    });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await enter.click();
    await watchMark(select);
    await select.click();
    await expect(select).toBeChecked();
    await expect(clear).toBeVisible();
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    expect((await samples(select, true)).every((scale) => scale === 1)).toBe(true);
  },
);
