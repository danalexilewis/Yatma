import { expect, test, type Locator, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

type Point = { x: number; y: number };
type Click = (
  target: Locator,
  action: string,
  consequence: string,
  result: Locator,
  verify?: () => Promise<void>,
) => Promise<void>;

/** Run real clicks and assertions in every test. Only the storyboard command records images. */
export async function storyboard(page: Page, title: string, flow: (click: Click) => Promise<void>) {
  const info = test.info();
  const recording = process.env.YATMA_STORYBOARD === "1";
  const directory = info.outputPath("storyboard");
  type Frame = Awaited<ReturnType<typeof frame>>;
  const steps: {
    action: string;
    consequence: string;
    before: Frame;
    after: Frame;
    point: Point;
  }[] = [];
  const binding = "point_" + randomUUID().replaceAll("-", "");
  const points: Point[] = [];
  if (recording) {
    await mkdir(directory, { recursive: true });
    await page.exposeFunction(binding, (position: Point) => {
      points.push(position);
    });
  }

  async function frame(locator: Locator, file: string) {
    await locator.scrollIntoViewIfNeeded();
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await page.screenshot({
      path: join(directory, file),
      scale: "css",
      animations: "disabled",
      caret: "hide",
    });
    const box = await locator.boundingBox();
    if (!box) throw new Error(`Missing target for ${file}`);
    return { file, box };
  }

  const click: Click = async (target, action, consequence, result, verify) => {
    await test.step(action + " → " + consequence, async () => {
      const id = String(steps.length + 1).padStart(2, "0");
      if (recording) await target.click({ trial: true });
      const before = recording ? await frame(target, id + "-before.png") : null;
      if (before) {
        points.length = 0;
        await page.evaluate((name) => {
          window.addEventListener(
            "pointerdown",
            (event) => {
              Reflect.get(window, name)({ x: event.clientX, y: event.clientY });
            },
            { once: true, capture: true },
          );
        }, binding);
      }
      await target.click();
      await verify?.();
      await expect(result, consequence).toBeVisible();
      if (!before) return;
      const after = await frame(result, id + "-after.png");
      const hit = points.pop();
      const { x, y, width, height } = before.box;
      if (!hit || hit.x < x - 1 || hit.x > x + width + 1 || hit.y < y - 1 || hit.y > y + height + 1)
        throw new Error(
          `The click missed the captured target for "${action}". Wait for layout to settle.`,
        );
      steps.push({ action, consequence, before, after, point: hit });
    });
  };
  await flow(click);
  if (!recording) return;
  if (!steps.length) throw new Error("A storyboard needs at least one click");
  const manifest = {
    version: 1,
    title,
    test: info.title,
    viewport: page.viewportSize(),
    browser: page.context().browser()?.version(),
    steps,
  };
  await writeFile(join(directory, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
}
