import { readFileSync } from "node:fs";
import { parseTask, printTask } from "./codec.mjs";
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "@playwright/test";

// Standalone Chromium capability probe. No app data or user-selected folders.
const server = createServer((_request, response) => {
  response.setHeader("Content-Type", "text/html");
  response.end('<iframe sandbox="allow-scripts" srcdoc="opaque origin"></iframe>');
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
const origin = `http://127.0.0.1:${server.address().port}`;
const profile = await mkdtemp(join(tmpdir(), "yatma-browser-"));
const launch = () => chromium.launchPersistentContext(profile, { headless: true });

async function readNote(page) {
  return page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const note = await root.getFileHandle("note.md");
    return (await note.getFile()).text();
  });
}

let context;
try {
  context = await launch();
  const [writer, contender] = await Promise.all([context.newPage(), context.newPage()]);
  await Promise.all([writer.goto(origin), contender.goto(origin)]);
  const denied = await contender.frames()[1].evaluate(async () => {
    try {
      await navigator.storage.getDirectory();
    } catch (error) {
      return error.name;
    }
  });
  assert.equal(denied, "SecurityError");

  await writer.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const note = await root.getFileHandle("note.md", { create: true });
    const stream = await note.createWritable();
    await stream.write("# Original");
    await stream.close();
    // Keep the unclosed stream reachable until this tab dies.
    await new Promise((resolve, reject) => {
      navigator.locks
        .request("workspace", async () => {
          window.pendingWrite = await note.createWritable();
          await window.pendingWrite.write("# Interrupted");
          resolve();
          await new Promise(() => {});
        })
        .catch(reject);
    });
  });
  const available = await contender.evaluate(() =>
    navigator.locks.request("workspace", { ifAvailable: true }, (lock) => Boolean(lock)),
  );
  assert.equal(available, false);
  assert.equal(await readNote(contender), "# Original");
  await writer.close();
  assert.equal(await readNote(contender), "# Original");
  await contender.evaluate(() =>
    navigator.locks.request("workspace", { signal: AbortSignal.timeout(5000) }, async () => {
      const root = await navigator.storage.getDirectory();
      const note = await root.getFileHandle("note.md");
      if ((await (await note.getFile()).text()) !== "# Original")
        throw Error("Interrupted write visible");
      const stream = await note.createWritable();
      await stream.write("# Recovered");
      await stream.close();
    }),
  );
  await context.close();
  context = await launch();
  const reader = await context.newPage();
  await reader.goto(origin);
  assert.equal(await readNote(reader), "# Recovered");

  // Kill the writer between two OPFS replacements. The next lock holder
  // must replay the durable decision before returning either Markdown file.
  const task = parseTask(
    readFileSync(new URL("../../docs/examples/repair-bike.md", import.meta.url), "utf8"),
  );
  const pair = [task, { ...task, id: "t_00000002" }];
  const before = pair.map(printTask);
  const after = pair.map((record) => printTask({ ...record, status: "done" }));
  const tab = await context.newPage();
  await tab.goto(origin);
  await tab.evaluate(
    async ({ before, after }) => {
      const root = await navigator.storage.getDirectory();
      async function write(name, text) {
        const file = await root.getFileHandle(name, { create: true });
        const stream = await file.createWritable();
        await stream.write(text);
        await stream.close();
      }
      await new Promise((resolve, reject) => {
        navigator.locks
          .request("workspace", async () => {
            await write("a.md", before[0]);
            await write("b.md", before[1]);
            await write("pending", JSON.stringify({ before, after }));
            await write("a.md", after[0]);
            resolve();
            await new Promise(() => {});
          })
          .catch(reject);
      });
    },
    { before, after },
  );
  await tab.close();
  const recovered = await reader.evaluate(() =>
    navigator.locks.request("workspace", { signal: AbortSignal.timeout(5000) }, async () => {
      const root = await navigator.storage.getDirectory();
      async function read(name) {
        const file = await root.getFileHandle(name);
        return (await file.getFile()).text();
      }
      const { before, after } = JSON.parse(await read("pending"));
      for (const [i, name] of ["a.md", "b.md"].entries()) {
        const current = await read(name);
        if (current === after[i]) continue;
        if (current !== before[i]) throw Error("Recovery conflict");
        const file = await root.getFileHandle(name);
        const stream = await file.createWritable();
        await stream.write(after[i]);
        await stream.close();
      }
      const result = await Promise.all(["a.md", "b.md"].map(read));
      if (result.some((text, i) => text !== after[i])) throw Error("Incomplete batch");
      await root.removeEntry("pending");
      return result;
    }),
  );
  assert.deepEqual(recovered, after);
  console.log("Two-document replay after writer termination passed");
  const session = await context.newCDPSession(reader);
  await session.send("Storage.overrideQuotaForOrigin", { origin, quotaSize: 65536 });
  const quota = await reader.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const note = await root.getFileHandle("note.md");
    try {
      const stream = await note.createWritable();
      await stream.write(new Uint8Array(1024 * 1024));
      await stream.close();
    } catch (error) {
      return error.name;
    }
  });
  assert.equal(quota, "QuotaExceededError");
  assert.equal(await readNote(reader), "# Recovered");
  console.log({
    chromium: context.browser().version(),
    platform: process.platform,
    opaqueOrigin: denied,
    quotaOverride: quota,
    opfs: "Original survived writer tab closure. Replacement survived restart and quota failure.",
    webLocks: "Contender blocked until writer closed, then acquired.",
    pickerExposed: await reader.evaluate(() => typeof window.showDirectoryPicker === "function"),
    folderAccess: "Import/export only. No user directory permission tested.",
  });
} finally {
  server.close();
  await context?.close();
  await rm(profile, { recursive: true, force: true });
}
