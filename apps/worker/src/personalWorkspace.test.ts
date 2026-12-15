import { createClient } from "@eddy-works/never-rest/client";
import { pairingContract } from "@yatma/contracts/health";
import { parseWorkspaceSetup } from "@yatma/core";
import * as Effect from "effect/Effect";
import * as Redacted from "effect/Redacted";
import { createHmac } from "node:crypto";
import { expect, it } from "vite-plus/test";

import { verifyClerkRequest } from "./auth.ts";
import { corsHeaders } from "./http/cors.ts";
import { pairingApi, personalEncryptionKey, personalOwner } from "./personalWorkspace.ts";

const origin = "https://example.owner.workers.dev";
const secret = `yatma1.user_owner.${"ab".repeat(32)}.${"cd".repeat(32)}`;
const setup = parseWorkspaceSetup(secret)!;

it("allows the native socket origin without admitting unrelated browser origins", () => {
  const web = "https://app.example.com";
  function socketHeaders(from: string) {
    const request = new Request(origin + "/rpc", {
      headers: { Origin: from, Upgrade: "websocket" },
    });
    return corsHeaders(request, "personal", web);
  }
  expect(socketHeaders(origin)).toEqual({});
  expect(socketHeaders(web)).toMatchObject({ "Access-Control-Allow-Origin": web });
  expect(socketHeaders("https://other.owner.workers.dev")).toBeNull();
});

function sign(role: string, challenge: string) {
  return createHmac("sha256", Buffer.from(setup.access, "hex"))
    .update(`yatma-personal-v1\n${role}\n${origin}\n${challenge}`)
    .digest("hex");
}

it("the pairing API proves only the server role for its own origin", async () => {
  const api = pairingApi(setup, origin);
  const client = createClient(pairingContract, {
    baseUrl: origin,
    fetch: (input, init) => api(new Request(input, init), undefined),
  });
  const nonce = "ab".repeat(32);
  const result = await client.proveWorkspace({ body: { nonce } });
  expect(result.isOk() && result.value.proof).toBe(sign("server", nonce));
  expect(personalEncryptionKey(secret)).toBe(
    Buffer.from(setup.encryption, "hex").toString("base64"),
  );
});

it("rejects a different origin, expired token, server proof or unconfigured deployment", () => {
  const ts = String(Date.now());
  const expired = String(Date.now() - 120000);
  const token = `p1.${ts}.${sign("client", ts)}`;
  expect(personalOwner(secret, origin, token)).toBe(setup.owner);
  expect(personalOwner("", origin, token)).toBeNull();
  expect(personalOwner(secret, "https://other.owner.workers.dev", token)).toBeNull();
  expect(personalOwner(secret, origin, `p1.${expired}.${sign("client", expired)}`)).toBeNull();
  expect(personalOwner(secret, origin, `p1.${ts}.${sign("server", ts)}`)).toBeNull();
});

it("uses the same owner for HTTPS and WSS and rejects dev credentials and URL tokens", async () => {
  const config = {
    stage: "personal",
    personalSetup: Redacted.make(secret),
    clerkSecretKey: null,
    clerkPublishableKey: null,
    clerkJwtAudience: null,
  };
  const ts = String(Date.now());
  const token = `p1.${ts}.${sign("client", ts)}`;
  async function auth(headers: Record<string, string>) {
    const request = new Request(origin + "/rpc?token=" + token, { headers });
    return Effect.runPromise(verifyClerkRequest(config, request));
  }
  await expect(auth({ authorization: "Bearer " + token })).resolves.toMatchObject({
    userId: setup.owner,
  });
  await expect(
    auth({ upgrade: "websocket", "sec-websocket-protocol": "yatma, " + token }),
  ).resolves.toMatchObject({ userId: setup.owner });
  await expect(auth({ authorization: "Bearer test-token" })).rejects.toBeDefined();
  await expect(auth({})).rejects.toBeDefined();
});
