import { randomBytes } from "node:crypto";
import { get } from "node:https";
import { healthContract } from "../../packages/contracts/src/health.ts";

const url = process.env.YATMA_TEST_BASE_URL;
const base = url && URL.canParse(url) ? new URL(url) : null;
if (
  !base ||
  base.protocol !== "https:" ||
  base.username ||
  base.password ||
  base.pathname !== "/" ||
  base.search ||
  base.hash ||
  ["localhost", "127.0.0.1", "[::1]"].includes(base.hostname)
) {
  console.error("Set YATMA_TEST_BASE_URL to a credential-free disposable HTTPS Worker origin.");
  process.exit(2);
}

async function request(path, method) {
  return fetch(new URL(path, base), {
    method,
    redirect: "error",
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(10_000),
  });
}

let stage;
for (const { path, method, output } of Object.values(healthContract)) {
  const response = await request(path, method);
  const result = await output["~standard"].validate(await response.json());
  if (
    response.status !== 200 ||
    result.issues ||
    !result.value.stage ||
    (stage !== undefined && stage !== result.value.stage)
  ) {
    throw new Error(`Invalid health response at ${path} (HTTP ${response.status})`);
  }
  stage = result.value.stage;
  console.log(`${method} ${path} passed`);
}
const invalid = await request(healthContract.getHealth.path, "POST");
if (invalid.status !== 404 || (await invalid.json()).code !== "route_not_found") {
  throw new Error("Expected a typed rejection for the undeclared health method");
}
console.log("Invalid health method rejected");

// Check the actual upgrade response. A generic WebSocket error could also mean a network failure.
await new Promise((resolve, reject) => {
  get(base, {
    headers: {
      Connection: "Upgrade",
      Upgrade: "websocket",
      "Sec-WebSocket-Version": "13",
      "Sec-WebSocket-Key": randomBytes(16).toString("base64"),
    },
    signal: AbortSignal.timeout(10_000),
  })
    .on("response", (response) => {
      response.resume();
      if (response.statusCode === 401) resolve();
      else
        reject(
          new Error(`Expected unauthenticated WSS rejection, received ${response.statusCode}`),
        );
    })
    .on("upgrade", (_, socket) => {
      socket.destroy();
      reject(new Error("Worker unexpectedly accepted anonymous WSS"));
    })
    .on("error", reject);
});
console.log("Unauthenticated WSS upgrade rejected");
