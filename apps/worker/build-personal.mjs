import { mkdir, writeFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem";
import * as NodePath from "@effect/platform-node/NodePath";
import * as Effect from "effect/Effect";

const webOrigin = new URL(process.env.YATMA_WEB_ORIGIN?.trim() || "https://localhost:8081");
if (
  webOrigin.protocol !== "https:" ||
  webOrigin.username ||
  webOrigin.password ||
  webOrigin.pathname !== "/" ||
  webOrigin.search ||
  webOrigin.hash
) {
  throw new Error("YATMA_WEB_ORIGIN must be the HTTPS origin of the hosted web app.");
}

// Use the same Effect entry and Durable Object bridge as the pinned Alchemy deployer.
const { WorkerBundle } = await import(
  new URL("./Cloudflare/Workers/Sources/Rolldown.js", import.meta.resolve("alchemy"))
);
const compatibility = { date: "2026-05-22", flags: ["nodejs_compat"] };
const bundle = await Effect.runPromise(
  Effect.gen(function* () {
    const builder = yield* WorkerBundle;
    return yield* builder.build({
      id: "personal",
      main: "./src/worker.ts",
      compatibility,
      entry: { kind: "effect", exports: { UserSpace: { kind: "durableObject" } } },
      stack: { name: "Yatma", stage: "personal" },
      extraOptions: { output: { codeSplitting: false, sourcemap: false } },
    });
  }).pipe(Effect.provide(NodeFileSystem.layer), Effect.provide(NodePath.layer)),
);
const [{ content }] = bundle.files;
const out = "dist/personal";
await mkdir(out, { recursive: true });
await writeFile(out + "/worker.js", content);
await writeFile(out + "/.dev.vars.example", "YATMA_SETUP=\n");
await writeFile(
  out + "/wrangler.jsonc",
  JSON.stringify(
    {
      name: "yatma-personal",
      main: "worker.js",
      no_bundle: true,
      compatibility_date: compatibility.date,
      compatibility_flags: compatibility.flags,
      workers_dev: true,
      vars: { CORS_ALLOWED_ORIGINS: webOrigin.origin },
      durable_objects: { bindings: [{ name: "UserSpace", class_name: "UserSpace" }] },
      migrations: [{ tag: "v1", new_sqlite_classes: ["UserSpace"] }],
      r2_buckets: [{ binding: "Images", bucket_name: "yatma-private-images" }],
    },
    null,
    2,
  ),
);
console.log("Personal Worker template", out, gzipSync(content).byteLength, "bytes gzipped");
