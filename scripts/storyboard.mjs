import { chromium } from "@playwright/test";
import { spawnSync } from "node:child_process";
import { readdir, readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { renderStoryboard } from "./render-storyboard.mjs";

const args = process.argv.slice(2);
let manifests;
if (args[0] === "--render") {
  manifests = args.slice(1);
} else {
  const output = join("artifacts", "storyboards", new Date().toISOString().replaceAll(":", "-"));
  const cli = createRequire(import.meta.url).resolve("@playwright/test/cli");
  const run = spawnSync(
    process.execPath,
    [cli, "test", ...args, "--grep", "@storyboard", "--output", output],
    {
      stdio: "inherit",
      env: { ...process.env, YATMA_STORYBOARD: "1" },
    },
  );
  if (run.error) throw run.error;
  if (run.status !== 0) process.exit(run.status ?? 1);
  manifests = (await readdir(output, { recursive: true }))
    .filter((file) => file.endsWith(join("storyboard", "manifest.json")))
    .map((file) => join(output, file));
}
if (!manifests.length)
  throw new Error(
    "No storyboard manifests. Select a tagged test or pass --render <manifest.json>.",
  );
const browser = await chromium.launch();
try {
  for (const file of manifests) {
    const directory = dirname(resolve(file));
    const manifest = JSON.parse(await readFile(file, "utf8"));
    const image = await renderStoryboard(browser, directory, manifest);
    console.log(image);
  }
} finally {
  await browser.close();
}
