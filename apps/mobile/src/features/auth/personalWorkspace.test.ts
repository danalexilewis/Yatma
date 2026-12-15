import { createHmac, randomBytes } from "node:crypto";
import { afterEach, expect, it, vi } from "vite-plus/test";

import {
  generateSetupCode,
  prepareWorkspace,
  workerOrigin,
  workspaceSession,
} from "./personalWorkspace";
import * as browser from "./workspaceKey.web";

vi.mock("expo-crypto", () => ({ getRandomBytesAsync: async (n: number) => randomBytes(n) }));
vi.mock("expo-secure-store", () => ({}));
afterEach(() => vi.unstubAllGlobals());

const owner = "user_a";
const origin = "https://yatma.my-cloud.workers.dev";
const access = "ab".repeat(32);
const code = "yatma1." + owner + "." + access + "." + "cd".repeat(32);

function proof(role: string, nonce: string) {
  return createHmac("sha256", Buffer.from(access, "hex"))
    .update(`yatma-personal-v1\n${role}\n${origin}\n${nonce}`)
    .digest("hex");
}

it("generates distinct per-user setup secrets and keeps encryption material off the device key", async () => {
  const first = await generateSetupCode(owner);
  expect(first).not.toEqual(await generateSetupCode(owner));
  await expect(prepareWorkspace("user_b", origin, first)).rejects.toThrow();
  await expect(prepareWorkspace(owner, origin, code)).resolves.toEqual({ origin, access });
});

it("rejects non-Worker addresses and anything carrying credentials or query data", () => {
  expect(workerOrigin("yatma.my-cloud.workers.dev/")).toBe(origin);
  for (const url of [
    "http://a.b.workers.dev",
    origin + ".example.org",
    origin + "/rpc",
    origin + "?token=abc",
    "https://a:b@a.b.workers.dev",
  ]) {
    expect(() => workerOrigin(url)).toThrow();
  }
});

it("requires a fresh proof before issuing credentials and retries without sending the setup code", async () => {
  let valid = false;
  const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(input, init);
    expect(req.url).toBe(origin + "/api/pair");
    expect(req.headers.has("authorization")).toBe(false);
    expect(req.redirect).toBe("error");
    const body = await req.text();
    expect(body).not.toContain(access);
    const { nonce } = JSON.parse(body);
    return Response.json({ proof: proof(valid ? "server" : "client", nonce) });
  });
  vi.stubGlobal("fetch", fetcher);
  const session = workspaceSession(await prepareWorkspace(owner, origin, code));
  await expect(session.getToken()).rejects.toThrow();
  valid = true;
  const [token] = await Promise.all([session.getToken(), session.getToken()]);
  const time = token.split(".")[1]!;
  expect(token).toBe(`p1.${time}.${proof("client", time)}`);
  expect(fetcher).toHaveBeenCalledTimes(2);
});

it("browser signing keys are non-extractable and agree with the Worker", async () => {
  const key = await browser.makeWorkspaceKey(origin, access);
  expect(key.access.extractable).toBe(false);
  const data = new TextEncoder().encode(`yatma-personal-v1\nclient\n${origin}\n123`);
  expect(await browser.signWorkspace(key, data)).toBe(proof("client", "123"));
});
